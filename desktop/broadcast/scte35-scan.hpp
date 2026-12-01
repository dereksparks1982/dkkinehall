#pragma once
// Additive, read-only SCTE-35 inspection for MPEG-TS recording files.
// This file does not modify the DK Kinehall tuner, decoder, playback or DVR.
// Uses UNMODIFIED VideoLAN biTStream SCTE-35 parsing headers at vendor/bitstream.
#include <bitstream/scte/35.h>
#include <array>
#include <algorithm>
#include <cstdint>
#include <istream>
#include <map>
#include <limits>
#include <string>
#include <vector>

namespace dk_cues {
struct Cue {
  unsigned pid=0;
  unsigned long long packet=0;
  unsigned command=0;
  bool encrypted=false;
  bool cancelled=false;
  bool out_of_network=false;
  bool has_event=false;
  uint32_t event=0;
  bool has_pts=false;
  double pts_seconds=0;
};
struct Report {
  unsigned long long packets=0;
  unsigned long long sections=0;
  unsigned long long bad_sections=0;
  unsigned long long cues_over_limit=0;
  std::vector<Cue> cues;
  bool transport_stream=false;
};
inline const char* command_name(unsigned type) {
  switch(type) {
    case SCTE35_NULL_COMMAND:return "splice_null";
    case SCTE35_INSERT_COMMAND:return "splice_insert";
    case SCTE35_TIME_SIGNAL_COMMAND:return "time_signal";
    case SCTE35_SCHEDULE_COMMAND:return "splice_schedule";
    case SCTE35_BANDWIDTH_RESERVATION_COMMAND:return "bandwidth_reservation";
    case SCTE35_PRIVATE_COMMAND:return "private_command";
    default:return "unknown";
  }
}
inline bool valid_section(const std::vector<uint8_t>& bytes) {
  if(bytes.size()<20||bytes.size()>4096||bytes[0]!=SCTE35_TABLE_ID)return false;
  if(3+psi_get_length(bytes.data())!=bytes.size())return false;
  // Reject impossible lengths before the upstream validator follows offsets.
  const unsigned command_length=scte35_get_command_length(bytes.data());
  if(command_length==0xfff||14u+command_length+2u+4u>bytes.size())return false;
  if(scte35_is_encrypted(bytes.data())) {
    // Encrypted sections require separate handling. Recognize, but do not
    // attempt to interpret private payload or emulate decryption.
    return psi_check_crc(bytes.data());
  }
  return scte35_validate(bytes.data());
}
inline void on_section(Report& report, unsigned pid,
                       unsigned long long packet,
                       const std::vector<uint8_t>& bytes,
                       size_t max_cues=std::numeric_limits<size_t>::max()) {
  ++report.sections;
  if(!valid_section(bytes)){++report.bad_sections;return;}
  if(report.cues.size()>=max_cues){++report.cues_over_limit;return;}
  Cue cue;cue.pid=pid;cue.packet=packet;
  cue.command=scte35_get_command_type(bytes.data());
  cue.encrypted=scte35_is_encrypted(bytes.data());
  if(!cue.encrypted&&cue.command==SCTE35_INSERT_COMMAND) {
    cue.has_event=true;cue.event=scte35_insert_get_event_id(bytes.data());
    cue.cancelled=scte35_insert_has_cancel(bytes.data());
    if(!cue.cancelled)cue.out_of_network=scte35_insert_has_out_of_network(bytes.data());
  }
  if(!cue.encrypted&&cue.command==SCTE35_TIME_SIGNAL_COMMAND) {
    const auto* splice=scte35_time_signal_get_splice_time(bytes.data());
    if(scte35_splice_time_has_time_specified(splice)) {
      const uint64_t pts=(scte35_splice_time_get_pts_time(splice)+
        scte35_get_pts_adjustment(bytes.data()))&((1ULL<<33)-1);
      cue.has_pts=true;cue.pts_seconds=double(pts)/90000.0;
    }
  }
  report.cues.push_back(cue);
}
inline Report scan(std::istream& in,size_t max_cues=std::numeric_limits<size_t>::max()) {
  Report report;
  std::map<unsigned,std::vector<uint8_t>> pending;
  std::map<unsigned,int> continuity;
  std::array<uint8_t,188> packet{};
  while(in.read(reinterpret_cast<char*>(packet.data()),packet.size())||
        in.gcount()==static_cast<std::streamsize>(packet.size())) {
    ++report.packets;
    if(packet[0]!=0x47)continue;
    report.transport_stream=true;
    if(packet[1]&0x80)continue;  // transport error
    const unsigned pid=((packet[1]&0x1f)<<8)|packet[2];
    if(pid==0x1fff)continue;
    const unsigned afc=(packet[3]>>4)&3;
    if(!(afc&1))continue;  // no payload
    size_t offset=4;
    if(afc&2) {
      const size_t adap=packet[offset];
      offset+=1+adap;
    }
    if(offset>=packet.size())continue;
    const int cc=packet[3]&0xf;
    const auto prev=continuity.find(pid);
    if(prev!=continuity.end()&&cc!=(prev->second+1)%16)
      pending.erase(pid);  // cannot stitch across a packet gap
    continuity[pid]=cc;
    auto& buf=pending[pid];
    const auto append=[&](const uint8_t* first,size_t length){
      if(buf.empty()&&(length==0||first[0]!=SCTE35_TABLE_ID))return;
      if(buf.size()+length>4096){buf.clear();return;}
      buf.insert(buf.end(),first,first+length);
      while(buf.size()>=3){
        if(buf[0]!=SCTE35_TABLE_ID){buf.clear();break;}
        const size_t expected=3+psi_get_length(buf.data());
        if(expected<20||expected>4096){buf.clear();break;}
        if(buf.size()<expected)break;
        std::vector<uint8_t> section(buf.begin(),buf.begin()+expected);
        on_section(report,pid,report.packets,section,max_cues);
        buf.erase(buf.begin(),buf.begin()+expected);
      }
    };
    const bool new_section=(packet[1]&0x40)!=0;
    if(new_section) {
      const size_t pointer=packet[offset];
      if(offset+1+pointer>packet.size()){pending.erase(pid);continue;}
      // The bytes ahead of the pointer may complete a previous section.
      if(pointer>0&&!buf.empty())append(packet.data()+offset+1,pointer);
      buf.clear();
      offset+=1+pointer;
      if(offset<packet.size())append(packet.data()+offset,packet.size()-offset);
    }else if(!buf.empty()){
      append(packet.data()+offset,packet.size()-offset);
    }
  }
  return report;
}
}  // namespace dk_cues
