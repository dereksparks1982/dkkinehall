#include "../atsc_stream.hpp"
#include <algorithm>
#include <cassert>
#include <cstdint>
#include <iostream>
#include <vector>

int main(){
  // Real MPEG-2 CRCs are required by the upstream VideoLAN parser.
  std::vector<unsigned char> pat={
    0x00,0xb0,0x0d,0x00,0x01,0xc1,0x00,0x00,
    0x00,0x03,0xe1,0x00,0x00,0x00,0x00,0x00
  };
  psi_set_crc(pat.data());
  assert(dk_atsc::valid_psi_section(pat,0x00));
  assert(dk_atsc::pmt_pid(pat,3)==0x100);
  assert(dk_atsc::pmt_pid(pat,4)==0);
  assert(dk_atsc::pmt_pid({},3)==0);
  assert(dk_atsc::pmt_pid(pat,0)==0);
  assert(dk_atsc::pmt_pid(pat,65536)==0);
  // Reject an exact-length, plausible but corrupted PAT even if kernel CRC
  // filtering is unavailable on a tuner.
  auto damaged_pat=pat;
  damaged_pat[9]^=1;
  assert(dk_atsc::pmt_pid(damaged_pat,3)==0);
  auto truncated_pat=pat;truncated_pat.pop_back();
  assert(dk_atsc::pmt_pid(truncated_pat,3)==0);
  auto extra_pat=pat;extra_pat.push_back(0x00);
  assert(dk_atsc::pmt_pid(extra_pat,3)==0);

  // Valid PMT: PCR/video PID 0x101, AC-3 PID 0x102. No descriptors.
  std::vector<unsigned char> pmt={
    0x02,0xb0,0x17,0x00,0x03,0xc1,0x00,0x00,
    0xe1,0x01,0xf0,0x00,
    0x02,0xe1,0x01,0xf0,0x00,
    0x81,0xe1,0x02,0xf0,0x00,
    0x00,0x00,0x00,0x00
  };
  psi_set_crc(pmt.data());
  assert(dk_atsc::valid_psi_section(pmt,0x02));
  const auto pids=dk_atsc::service_pids(pmt,3);
  assert(pids.size()==2);
  assert(std::find(pids.begin(),pids.end(),0x101)!=pids.end());
  assert(std::find(pids.begin(),pids.end(),0x102)!=pids.end());
  assert(dk_atsc::service_pids(pmt,2).empty());
  assert(dk_atsc::service_pids({},3).empty());
  auto damaged_pmt=pmt;
  damaged_pmt[14]^=1;
  assert(dk_atsc::service_pids(damaged_pmt,3).empty());
  auto truncated_pmt=pmt;truncated_pmt.pop_back();
  assert(dk_atsc::service_pids(truncated_pmt,3).empty());
  auto bad_descriptor=pmt;
  bad_descriptor[15]=0xFF; // impossible elementary-stream descriptor length
  psi_set_crc(bad_descriptor.data());
  assert(dk_atsc::service_pids(bad_descriptor,3).empty());
  std::cout<<"VideoLAN biTStream ATSC PAT/PMT selection and CRC rejection: passed\n";
  return 0;
}
