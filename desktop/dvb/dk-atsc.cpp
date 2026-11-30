// DK Kinehall ATSC 1.0 helper. Backend ported from DK Media Plus.
#include "tuner_backend.hpp"
#include "atsc_stream.hpp"
#include <iostream>
#include <algorithm>
#include <iomanip>
#include <cstdlib>
#include <regex>
#include <string>
#include <vector>
#include <stdexcept>
using namespace reddmedia;
static void quoted(const std::string& text){
    std::cout << '"';
    for(unsigned char c:text){
        if(c=='"'||c=='\\') std::cout << '\\' << c;
        else if(c<32 || c>=127) std::cout << "\\u00" << std::hex << std::setw(2) << std::setfill('0') << unsigned(c) << std::dec;
        else std::cout << c;
    }
    std::cout << '"';
}
static void output(const std::vector<LiveTvChannel>& channels,const std::vector<LiveTvProgram>& programs){
    std::cout << "{\"channels\":[";
    bool first=true;
    for(const auto& c:channels){
        if(!first)std::cout << ',';
        first=false;
        std::cout << "{\"number\":";quoted(c.id);std::cout << ",\"name\":";quoted(c.name);
        std::cout << ",\"frequency\":";quoted(c.frequency);
        std::cout << ",\"program\":" << c.program_number << ",\"sourceId\":" << c.source_id << '}';
    }
    std::cout << "],\"programs\":[";
    first=true;
    for(const auto& p:programs){
        if(!first)std::cout << ',';
        first=false;
        std::cout << "{\"number\":";quoted(p.channel_id);std::cout << ",\"title\":";quoted(p.title);
        std::cout << ",\"desc\":";quoted(p.description);
        std::cout << ",\"start\":" << p.start_unix << ",\"end\":" << p.start_unix+p.duration_seconds << '}';
    }
    std::cout << "]}\n";
}
int main(int argc,char** argv){
    if(argc==2&&std::string(argv[1])=="--capabilities"){std::cout<<"{\"scan\":true,\"stream\":true,\"guideLive\":true}\n";return 0;}
    if(argc!=4&&argc!=5)return 2;
    const std::string action=argv[1],device=argv[2],cache=argv[3];
    if((action!="scan"&&action!="guide"&&action!="cached"&&action!="stream"&&action!="guide-live")||
        ((action=="stream"||action=="guide-live")?argc!=5:argc!=4)||
        !std::regex_match(device,std::regex("adapter[0-9]{1,4}/frontend[0-9]{1,4}"))||cache.empty()||cache[0]!='/')return 2;
    if(setenv("XDG_CONFIG_HOME",cache.c_str(),1)!=0)return 2;
    try{
        NougatTunerBackend backend;
        if(action=="stream"||action=="guide-live"){
            const std::string selected=argv[4];
            if(!std::regex_match(selected,std::regex("[0-9]{1,4}\\.[0-9]{1,4}")))return 2;
            const auto stored=backend.load_channels();
            const auto found=std::find_if(stored.begin(),stored.end(),[&](const LiveTvChannel& c){
                return c.id==selected && c.program_number>0 && !c.frequency.empty();
            });
            if(found==stored.end()){std::cerr<<"Selected channel not in scanned ATSC lineup; rescan channels\n";return 3;}
            std::string status;
            const auto tuners=backend.detect(status);
            const auto selectedTuner=std::find_if(tuners.begin(),tuners.end(),[&](const TunerDevice& t){
                return t.id==device&&t.backend=="Linux DVB"&&t.readable;
            });
            if(selectedTuner==tuners.end()){std::cerr<<"Local tuner unavailable or permission denied\n";return 3;}
            if(action=="guide-live"){
                // The existing DK Media Plus PSIP reader opens additional demux
                // section filters without retuning the playing DVB frontend.
                auto channels=stored;
                auto programs=backend.load_guide();
                if(!backend.refresh_current_multiplex_guide(*selectedTuner,*found,channels,programs,status)){
                    std::cerr<<status<<'\n';return 4;
                }
                output(channels,programs);return 0;
            }
            return dk_atsc::stream(*selectedTuner,*found);
        }
        auto channels=backend.load_channels();auto programs=backend.load_guide();
        if(action!="cached"){
            std::string status;
            auto tuners=backend.detect(status);
            auto it=std::find_if(tuners.begin(),tuners.end(),[&](const TunerDevice& t){return t.id==device&&t.backend=="Linux DVB"&&t.readable;});
            if(it==tuners.end()){std::cerr<<"Tuner unavailable\n";return 3;}
            const auto callback=[](const ChannelScanProgress& p){
                std::cerr << "PROGRESS " << p.completed << ' ' << p.total << ' ' << p.channels_found << '\n' << std::flush;
                return true;
            };
            bool ok=action=="scan"?backend.scan_channels(*it,channels,status,callback):backend.refresh_guide(*it,channels,programs,status,callback);
            if(!ok){std::cerr<<status<<'\n';return 4;}
            if(action=="scan"){programs.clear();std::string error;if(!backend.save_guide(programs,error)){std::cerr<<error<<'\n';return 4;}}
        }
        output(channels,programs);
        return 0;
    }catch(const std::exception& e){std::cerr<<e.what()<<'\n';return 5;}
}
