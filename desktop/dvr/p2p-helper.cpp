// DK Kinehall native P2P helper. Real DK Media Plus engine, not a stub.
#include "p2p_engine.hpp"
#include "p2p_stream_server.hpp"
#include <cmath>
#include <iomanip>
#include <iostream>
#include <sstream>
#include <stdexcept>
#include <string>
#include <vector>
static std::string quote(const std::string& s){
 std::ostringstream o;o<<'"';
 for(unsigned char c:s){if(c=='"')o<<"\\\"";else if(c=='\\')o<<"\\\\";
 else if(c=='\n')o<<"\\n";else if(c=='\r')o<<"\\r";else if(c=='\t')o<<"\\t";
 else if(c<32||c==127)o<<"\\u"<<std::hex<<std::setw(4)<<std::setfill('0')<<unsigned(c)<<std::dec;
 else o<<char(c);}o<<'"';return o.str();
}
static double number(double v){return std::isfinite(v)?v:0;}
static int check(const std::string& s,int lo=0,int hi=100000000){
 std::size_t n=0;const long long x=std::stoll(s,&n);
 if(n!=s.size()||x<lo||x>hi)throw std::runtime_error("Invalid P2P integer");return int(x);
}
static double dec(const std::string& s){std::size_t n=0;double x=std::stod(s,&n);
 if(n!=s.size()||!std::isfinite(x)||x<0||x>1000000)throw std::runtime_error("Invalid P2P number");return x;}
static std::vector<std::string> fields(const std::string& s){
 std::vector<std::string> v;std::size_t start=0;
 for(;;){auto end=s.find('\t',start);v.push_back(s.substr(start,end==std::string::npos?end:end-start));
 if(end==std::string::npos)return v;start=end+1;if(v.size()>16)throw std::runtime_error("Too many arguments");}
}
static std::string status(const P2PStatus& s){
 std::ostringstream o;o<<"{\"name\":"<<quote(s.name)<<",\"error\":"<<quote(s.error)
 <<",\"state\":"<<quote(s.state)<<",\"save_path\":"<<quote(s.save_path)
 <<",\"active\":"<<(s.active?"true":"false")<<",\"metadata_ready\":"<<(s.metadata_ready?"true":"false")
 <<",\"seeding\":"<<(s.seeding?"true":"false")<<",\"paused\":"<<(s.paused?"true":"false")
 <<",\"progress\":"<<number(s.progress)<<",\"selected_progress\":"<<number(s.selected_progress)
 <<",\"downloaded\":"<<s.downloaded<<",\"total\":"<<s.total
 <<",\"download_rate\":"<<s.download_rate<<",\"upload_rate\":"<<s.upload_rate
 <<",\"download_limit\":"<<s.download_limit<<",\"upload_limit\":"<<s.upload_limit
 <<",\"total_uploaded\":"<<s.total_uploaded<<",\"total_downloaded\":"<<s.total_downloaded
 <<",\"share_ratio\":"<<number(s.share_ratio)<<",\"peers\":"<<s.peers<<",\"seeds\":"<<s.seeds
 <<",\"known_peers\":"<<s.known_peers<<",\"known_seeds\":"<<s.known_seeds
 <<",\"tracker_count\":"<<s.tracker_count<<",\"queue_position\":"<<s.queue_position
 <<",\"selected_size\":"<<s.selected_size<<",\"selected_buffered_bytes\":"<<s.selected_buffered_bytes
 <<",\"has_incoming\":"<<(s.has_incoming?"true":"false")<<"}";return o.str();
}
static std::string files(const std::vector<P2PFileInfo>& list){
 std::ostringstream o;o<<'[';bool first=true;
 for(const auto& f:list){if(!first)o<<',';first=false;o<<"{\"index\":"<<f.index
 <<",\"path\":"<<quote(f.path)<<",\"size\":"<<f.size
 <<",\"priority\":"<<f.priority<<",\"video\":"<<(f.video?"true":"false")<<"}";}o<<']';return o.str();
}
static std::string trackers(const std::vector<P2PTrackerInfo>& list){
 std::ostringstream o;o<<'[';bool first=true;
 for(const auto& t:list){if(!first)o<<',';first=false;o<<"{\"url\":"<<quote(t.url)
 <<",\"message\":"<<quote(t.message)<<"}";}o<<']';return o.str();
}
int main(int argc,char**argv){
 try{
 P2PEngine e;if(argc==2&&std::string(argv[1])=="--version"){
 std::cout<<"DK Kinehall P2P "<<e.libtorrent_version()<<'\n';return 0;}
 P2PStreamServer stream(e);
 std::string line;
 while(std::getline(std::cin,line)){
  bool ok=true,quit=false;int id=0;std::string error,extra;
  try{
   if(line.size()>20000)throw std::runtime_error("Oversized IPC command");
   const auto v=fields(line);
   if(v.size()<2)throw std::runtime_error("Missing P2P action");
   id=check(v[0],1,2147483647);const auto& act=v[1];
   auto arg=[&v](unsigned i)->const std::string&{if(i>=v.size())throw std::runtime_error("Missing P2P argument");return v[i];};
   if(act=="start-magnet")ok=e.start_magnet(arg(2),arg(3),error);
   else if(act=="start-torrent")ok=e.start_torrent_file(arg(2),arg(3),error);
   else if(act=="restore"){ok=e.restore_last(error);if(!ok&&error.empty())error="Saved P2P data unavailable";}
   else if(act=="pause")ok=e.pause_transfer(error);
   else if(act=="resume")ok=e.resume_transfer(error);
   else if(act=="remove"){stream.stop();ok=e.remove_transfer(error);}
   else if(act=="status"){e.enforce_seed_rules();
    const auto settings=e.plus_settings();
    extra=",\"status\":"+status(e.status())+",\"files\":"+files(e.files())
    +",\"settings\":{\"download_limit_kib\":"+std::to_string(settings.download_limit_kib)
    +",\"upload_limit_kib\":"+std::to_string(settings.upload_limit_kib)
    +",\"seed_ratio_limit\":"+std::to_string(number(settings.seed_ratio_limit))
    +",\"seed_time_limit_minutes\":"+std::to_string(settings.seed_time_limit_minutes)+"}";
   }
   else if(act=="files")extra=",\"files\":"+files(e.files());
   else if(act=="trackers")extra=",\"trackers\":"+trackers(e.trackers());
   else if(act=="tracker-add")ok=e.add_tracker(arg(2),error);
   else if(act=="tracker-remove")ok=e.remove_tracker(arg(2),error);
   else if(act=="select"){stream.stop();ok=e.select_file(check(arg(2),0,100000),error);}
   else if(act=="priority")ok=e.set_file_priority(check(arg(2),0,100000),check(arg(3),0,7),error);
   else if(act=="network")ok=e.configure_network(check(arg(2),10,500),check(arg(3),0,65535),check(arg(4),0,1)!=0,check(arg(5),0,1)!=0,arg(6),check(arg(7),0,65535),error);
   else if(act=="limits")ok=e.set_speed_limits(check(arg(2)),check(arg(3)),error);
   else if(act=="seed-rules")ok=e.set_seed_rules(dec(arg(2)),check(arg(3)),error);
   else if(act=="queue-up")ok=e.queue_up(error);
   else if(act=="queue-down")ok=e.queue_down(error);
   else if(act=="reannounce")ok=e.force_reannounce(error);
   else if(act=="recheck")ok=e.force_recheck(error);
   else if(act=="stream-start"){ok=stream.start(error);if(ok)extra=",\"url\":"+quote(stream.url());}
   else if(act=="stream-stop")stream.stop();
   else if(act=="version")extra=",\"version\":"+quote(e.libtorrent_version());
   else if(act=="quit"){stream.stop();e.shutdown();quit=true;}
   else throw std::runtime_error("Unknown P2P action");
  }catch(const std::exception& exc){ok=false;error=exc.what();}
  std::cout<<"{\"id\":"<<id<<",\"ok\":"<<(ok?"true":"false")
  <<(ok?extra:",\"error\":"+quote(error))<<"}"<<std::endl;
  if(quit)break;
 }
 stream.stop();e.shutdown();return 0;
 }catch(const std::exception& exc){std::cerr<<exc.what()<<'\n';return 1;}
}
