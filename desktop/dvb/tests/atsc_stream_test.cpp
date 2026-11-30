#include "../atsc_stream.hpp"
#include <algorithm>
#include <cassert>
#include <iostream>
#include <vector>
int main(){
  // Synthetic ATSC program association section: service 3 -> PMT PID 0x100.
  const std::vector<unsigned char> pat={
    0x00,0xb0,0x0d,0x00,0x01,0xc1,0x00,0x00,
    0x00,0x03,0xe1,0x00,0x00,0x00,0x00,0x00
  };
  assert(dk_atsc::pmt_pid(pat,3)==0x100);
  assert(dk_atsc::pmt_pid(pat,4)==0);
  assert(dk_atsc::pmt_pid({},3)==0);
  // Synthetic PMT: PCR/video PID 0x101, AC-3 PID 0x102.
  const std::vector<unsigned char> pmt={
    0x02,0xb0,0x17,0x00,0x03,0xc1,0x00,0x00,
    0xe1,0x01,0xf0,0x00,
    0x02,0xe1,0x01,0xf0,0x00,
    0x81,0xe1,0x02,0xf0,0x00,
    0x00,0x00,0x00,0x00
  };
  const auto pids=dk_atsc::service_pids(pmt,3);
  assert(pids.size()==2);
  assert(std::find(pids.begin(),pids.end(),0x101)!=pids.end());
  assert(std::find(pids.begin(),pids.end(),0x102)!=pids.end());
  assert(dk_atsc::service_pids(pmt,2).empty());
  assert(dk_atsc::service_pids({},3).empty());
  std::cout<<"ATSC PAT/PMT service selection: passed\n";
  return 0;
}
