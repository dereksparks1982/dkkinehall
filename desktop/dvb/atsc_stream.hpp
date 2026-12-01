#pragma once
// DK Kinehall Linux ATSC 1.0 transport streamer. This adds no separate player.
// The caller validates the tuner and saved channel using the original backend.
#include "tuner_backend.hpp"
// Unmodified VideoLAN biTStream headers, bundled with this source at build time.
#include <bitstream/mpeg/psi/pat.h>
#include <bitstream/mpeg/psi/pmt.h>
#include <algorithm>
#include <cerrno>
#include <csignal>
#include <cstdint>
#include <cstring>
#include <fcntl.h>
#include <iostream>
#include <linux/dvb/dmx.h>
#include <linux/dvb/frontend.h>
#include <poll.h>
#include <string>
#include <sys/ioctl.h>
#include <unistd.h>
#include <vector>

namespace dk_atsc {
using reddmedia::LiveTvChannel;
using reddmedia::TunerDevice;

class FD {
 public:
  explicit FD(int value=-1): fd_(value) {}
  ~FD(){if(fd_>=0)::close(fd_);}
  FD(const FD&)=delete;
  FD& operator=(const FD&)=delete;
  int get() const{return fd_;}
  explicit operator bool() const{return fd_>=0;}
 private:
  int fd_;
};

inline bool section(const std::string& demux, unsigned short pid, unsigned char table,
                    std::vector<unsigned char>& output, int timeout_ms) {
  FD fd(::open(demux.c_str(),O_RDWR|O_NONBLOCK|O_CLOEXEC));
  if(!fd)return false;
  dmx_sct_filter_params filter{};
  filter.pid=pid;
  filter.filter.filter[0]=table;
  filter.filter.mask[0]=0xff;
  filter.timeout=timeout_ms;
  filter.flags=DMX_IMMEDIATE_START|DMX_CHECK_CRC;
  if(::ioctl(fd.get(),DMX_SET_FILTER,&filter)!=0)return false;
  unsigned char buffer[4096];
  for(int elapsed=0;elapsed<timeout_ms;elapsed+=250){
    pollfd request{fd.get(),POLLIN,0};
    if(::poll(&request,1,250)<=0)continue;
    const ssize_t count=::read(fd.get(),buffer,sizeof(buffer));
    if(count<12||buffer[0]!=table)continue;
    const size_t length=3+(((buffer[1]&0x0f)<<8)|buffer[2]);
    if(length>static_cast<size_t>(count)||length>sizeof(buffer))continue;
    output.assign(buffer,buffer+length);
    return true;
  }
  return false;
}

// PSI sections are already complete in Linux DVB demux output. Validate their
// declared lengths *before* calling the upstream header-only decoders.
inline bool valid_psi_section(const std::vector<unsigned char>& bytes,
                              unsigned char table) {
  if(bytes.size()<12||bytes.size()>4096||bytes[0]!=table)return false;
  const size_t length=static_cast<size_t>(3+psi_get_length(bytes.data()));
  if(length!=bytes.size())return false;
  return psi_validate(bytes.data())&&psi_check_crc(bytes.data());
}
inline unsigned short pmt_pid(const std::vector<unsigned char>& pat,int program){
  if(program<=0||program>65535||!valid_psi_section(pat,0x00)||
     !pat_validate(pat.data()))return 0;
  // MPEG-2 PAT max size permits fewer than 256 program entries.
  auto* section=const_cast<uint8_t*>(pat.data());
  for(unsigned i=0;i<254;i++){
    auto* entry=pat_get_program(section,static_cast<uint8_t>(i));
    if(!entry)break;
    if(patn_get_program(entry)==program)return patn_get_pid(entry);
  }
  return 0;
}
inline std::vector<unsigned short> service_pids(const std::vector<unsigned char>& pmt,int program){
  std::vector<unsigned short> pids;
  if(program<=0||program>65535||!valid_psi_section(pmt,0x02)||
     psi_get_tableidext(pmt.data())!=program||!pmt_validate(pmt.data()))return pids;
  const auto add=[&](unsigned short value){
    if(value!=0x1fff&&std::find(pids.begin(),pids.end(),value)==pids.end())pids.push_back(value);
  };
  // VideoLAN provides descriptor boundary validation and PID extraction.
  add(pmt_get_pcrpid(pmt.data()));
  auto* section=const_cast<uint8_t*>(pmt.data());
  pmt_each_es(section,es){
    if(pids.size()>=32)break;
    add(pmtn_get_pid(es));
  }
  return pids;
}
inline bool add_ts_filter(const std::string& demux,unsigned short pid,std::vector<int>& filters){
  int fd=::open(demux.c_str(),O_RDWR|O_NONBLOCK|O_CLOEXEC);
  if(fd<0)return false;
  dmx_pes_filter_params f{};
  f.pid=pid;f.input=DMX_IN_FRONTEND;f.output=DMX_OUT_TS_TAP;
  f.pes_type=DMX_PES_OTHER;f.flags=DMX_IMMEDIATE_START;
  if(::ioctl(fd,DMX_SET_PES_FILTER,&f)!=0){::close(fd);return false;}
  filters.push_back(fd);return true;
}
inline int stream(const TunerDevice& tuner,const LiveTvChannel& channel) {
  // All tuning parameters come from the locally scanned backend TSV, not renderer input.
  if(!tuner.readable||tuner.frontend_path.rfind("/dev/dvb/adapter",0)!=0)return 3;
  unsigned long long frequency=0;
  try{frequency=std::stoull(channel.frequency);}catch(...){return 4;}
  if(frequency<50000000ULL||frequency>900000000ULL||
     channel.program_number<1||channel.program_number>65535)return 4;
  const std::string prefix=tuner.frontend_path.substr(0,tuner.frontend_path.find_last_of('/'));
  const std::string demux=prefix+"/demux0",dvr=prefix+"/dvr0";
  FD frontend(::open(tuner.frontend_path.c_str(),O_RDWR|O_CLOEXEC));
  if(!frontend){std::cerr<<"ATSC frontend is not accessible\n";return 5;}
  dtv_property props[5]{};
  props[0].cmd=DTV_CLEAR;
  props[1].cmd=DTV_DELIVERY_SYSTEM;props[1].u.data=SYS_ATSC;
  props[2].cmd=DTV_FREQUENCY;props[2].u.data=static_cast<unsigned>(frequency);
  props[3].cmd=DTV_MODULATION;props[3].u.data=VSB_8;
  props[4].cmd=DTV_TUNE;
  dtv_properties tune{};tune.num=5;tune.props=props;
  if(::ioctl(frontend.get(),FE_SET_PROPERTY,&tune)!=0){
    std::cerr<<"ATSC tune failed: "<<std::strerror(errno)<<"\n";return 6;
  }
  bool locked=false;
  for(int waited=0;waited<5000;waited+=100){
    fe_status_t status{};
    if(::ioctl(frontend.get(),FE_READ_STATUS,&status)==0&&(status&FE_HAS_LOCK)){locked=true;break;}
    ::usleep(100000);
  }
  if(!locked){std::cerr<<"No ATSC signal lock for selected frequency\n";return 7;}
  std::vector<unsigned char> pat,pmt;
  if(!section(demux,0x0000,0x00,pat,5000)){
    std::cerr<<"ATSC PAT not found\n";return 8;
  }
  const unsigned short pid=pmt_pid(pat,channel.program_number);
  if(pid==0||!section(demux,pid,0x02,pmt,5000)){
    std::cerr<<"Selected ATSC service PMT not found; rescan channels\n";return 9;
  }
  const auto components=service_pids(pmt,channel.program_number);
  if(components.empty()){std::cerr<<"ATSC service contains no decodable streams\n";return 10;}
  std::vector<unsigned short> pids{0x0000,pid};
  for(const auto value:components)if(std::find(pids.begin(),pids.end(),value)==pids.end())pids.push_back(value);
  std::vector<int> filters;
  for(unsigned short selected:pids)if(!add_ts_filter(demux,selected,filters)){
    for(int descriptor:filters)::close(descriptor);
    std::cerr<<"Cannot attach DVB transport PID filter: "<<selected<<"\n";return 11;
  }
  FD stream(::open(dvr.c_str(),O_RDONLY|O_NONBLOCK|O_CLOEXEC));
  if(!stream){for(int descriptor:filters)::close(descriptor);std::cerr<<"ATSC DVR transport input unavailable\n";return 12;}
  ::signal(SIGPIPE,SIG_IGN);
  unsigned char bytes[188*256];
  unsigned idle=0;
  int result=0;
  while(true){
    pollfd request{stream.get(),POLLIN,0};
    const int ready=::poll(&request,1,1500);
    if(ready<0){if(errno==EINTR)continue;result=13;break;}
    if(ready==0){if(++idle>20){result=14;break;}continue;}
    const ssize_t count=::read(stream.get(),bytes,sizeof(bytes));
    if(count<0){if(errno==EINTR||errno==EAGAIN)continue;result=15;break;}
    if(count==0){if(++idle>20){result=14;break;}continue;}
    idle=0;
    for(ssize_t offset=0;offset<count;){
      const ssize_t written=::write(STDOUT_FILENO,bytes+offset,static_cast<size_t>(count-offset));
      if(written<0){if(errno==EINTR)continue;result=errno==EPIPE?0:16;goto finish;}
      offset+=written;
    }
  }
finish:
  for(int descriptor:filters)::close(descriptor);
  return result;
}
} // namespace dk_atsc
