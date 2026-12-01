#include "../scte35-scan.hpp"
#include <cassert>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <iostream>
#include <sstream>
#include <string>
#include <vector>

static std::vector<uint8_t> time_signal(uint64_t pts) {
  std::vector<uint8_t> section(26,0);
  scte35_time_signal_init(section.data(),4);
  auto* splice=scte35_time_signal_get_splice_time(section.data());
  scte35_splice_time_init(splice);
  scte35_splice_time_set_time_specified(splice,true);
  scte35_splice_time_set_pts_time(splice,pts);
  psi_set_length(section.data(),static_cast<uint16_t>(section.size()-3));
  psi_set_crc(section.data());
  return section;
}
static std::string ts_packet(const std::vector<uint8_t>& section,unsigned pid=0x145) {
  std::string bytes(188,char(0xff));
  bytes[0]=0x47;
  bytes[1]=char(0x40|((pid>>8)&0x1f));
  bytes[2]=char(pid&0xff);
  bytes[3]=char(0x10);
  bytes[4]=0; // PSI pointer field
  assert(section.size()<183);
  std::memcpy(&bytes[5],section.data(),section.size());
  return bytes;
}
int main(){
  const auto section=time_signal(900000);
  assert(dk_cues::valid_section(section));
  assert(scte35_get_command_type(section.data())==SCTE35_TIME_SIGNAL_COMMAND);
  std::istringstream in(ts_packet(section));
  auto report=dk_cues::scan(in);
  assert(report.transport_stream);
  assert(report.packets==1);
  assert(report.sections==1);
  assert(report.cues.size()==1);
  assert(report.cues[0].command==SCTE35_TIME_SIGNAL_COMMAND);
  assert(report.cues[0].pid==0x145);
  assert(report.cues[0].has_pts);
  assert(std::fabs(report.cues[0].pts_seconds-10.0)<0.001);

  auto damaged=section;
  damaged[15]^=1;
  assert(!dk_cues::valid_section(damaged));
  std::istringstream broken(ts_packet(damaged));
  report=dk_cues::scan(broken);
  assert(report.cues.empty());
  assert(report.bad_sections==1);

  std::istringstream noCue(std::string(188,char(0)));
  report=dk_cues::scan(noCue);
  assert(!report.transport_stream);
  assert(report.cues.empty());

  std::istringstream limit(ts_packet(section));
  report=dk_cues::scan(limit,0);
  assert(report.cues.empty());
  assert(report.cues_over_limit==1);
  std::cout<<"Standalone VideoLAN SCTE-35 cue scan PASS\n";
  return 0;
}
