// Standalone read-only cue inspector. Does not tune a device or play media.
#include "scte35-scan.hpp"
#include <fstream>
#include <iomanip>
#include <iostream>

int main(int argc,char** argv) {
  if(argc!=2) {
    std::cerr<<"Usage: dk-scte35 <local MPEG-TS recording>\n";
    return 2;
  }
  std::ifstream in(argv[1],std::ios::binary);
  if(!in){std::cerr<<"Cannot open recording\n";return 3;}
  const auto report=dk_cues::scan(in);
  if(!report.transport_stream) {
    std::cerr<<"Not a supported 188-byte MPEG-TS recording\n";return 4;
  }
  std::cout<<"{\"format\":\"mpegts-188\",\"packets\":"<<report.packets
           <<",\"sections\":"<<report.sections
           <<",\"badSections\":"<<report.bad_sections
           <<",\"omittedCues\":"<<report.cues_over_limit
           <<",\"cues\":[";
  bool first=true;
  for(const auto& c:report.cues) {
    if(!first)std::cout<<",";
    first=false;
    std::cout<<"{\"pid\":"<<c.pid<<",\"packet\":"<<c.packet
             <<",\"command\":\""<<dk_cues::command_name(c.command)
             <<"\",\"encrypted\":"<<(c.encrypted?"true":"false");
    if(c.has_event)
      std::cout<<",\"eventId\":"<<c.event
               <<",\"cancelled\":"<<(c.cancelled?"true":"false")
               <<",\"outOfNetwork\":"<<(c.out_of_network?"true":"false");
    if(c.has_pts)
      std::cout<<",\"ptsSeconds\":"<<std::fixed<<std::setprecision(3)
               <<c.pts_seconds;
    std::cout<<"}";
  }
  std::cout<<"]}\n";
  return 0;
}
