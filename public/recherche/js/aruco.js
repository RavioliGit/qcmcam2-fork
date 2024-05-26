/*
Copyright (c) 2020 Damiano Falcioni
Copyright (c) 2011 Juan Mellado

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
*/

/*
References:
- "ArUco: a minimal library for Augmented Reality applications based on OpenCv"
  http://www.uco.es/investiga/grupos/ava/node/26
- "js-aruco: a port to JavaScript of the ArUco library"
  https://github.com/jcmellado/js-aruco
*/
import CV from './cv copy.js'

const AR = {}

AR.DICTIONARIES = {
  ARUCO_MIP_16h3: {
    nBits: 16,
    tau: 3,
    codeList: [0x5867,0x8b03,0x2537,0xb6c7,0xe45,0x161,0x219,0x859b,0x87,0xc93f,0x905f,0x3e73,0x6ab7,0x1baf,0x6f0f,0x23d3,0x47a5,0x8cf7,0x83cf,0x9205,0x29a5,0x8033,0x857d,0xa4af,0x422f,0x1d07,0x4ee3,0x64c5,0xaa7f,0x4b75,0x34db,0x926,0x262,0x501d,0x415,0x6201,0x2064,0x2d5,0x10b,0x9427,0xc16b,0xa603,0x911,0x1043,0x87b,0xccf,0x162b,0x9ab3,0x30b7,0xad0b,0x60a6,0x3845,0xce2b,0xadc7,0x612,0x4253,0x9cc3,0xc23,0x409b,0x8e87,0x98e5,0x20f1,0xa807,0x1bf,0x7023,0xdf1,0x2957,0x26b3,0xd80f,0x4076,0x233b,0x32e3,0x7a85,0x4349,0xc857,0x41c6,0x3813,0x6d97,0x324f,0xe3f,0x47ff,0x2217,0xdd6f,0x48b1,0x8b95,0xd9c7,0x1a7d,0x867b,0xb7ff,0x7fa7,0x478b,0x6d43,0x6167,0x8f67,0xcda7,0x5cb7,0xf3af,0x889f,0x2fdf,0xd2e7,0x553,0xbc1f,0x7607,0x2a61,0x11eb,0xa457,0x789f,0x2e95,0xb46b,0x39ff,0x4fb6,0x647f,0x250d,0x5883,0xc5d7,0xe73f,0x129f,0x548f,0xb253,0x635f,0x1ed7,0xc647,0xa1f7,0x565f,0x7e6f,0xe10f,0xf56,0xf2df,0x87a3,0x4b87,0x24f6,0xafb7,0x3bc7,0x51a7,0x6a47,0x4c46,0x6723,0x2787,0x2667,0x2f13,0x50d7,0x680d,0x7ad3,0x454f,0x6c35,0xf17f,0x6b91,0x4011,0x16,0x2022,0xa1,0x142,0x40f,0x1025,0xcb,0x45,0x4427,0x8491,0x2292,0x482b,0x8221,0x8293,0xf7,0x7d,0x601,0x84a5,0x2443,0x806f,0x21c1,0x4825,0x466,0x742d,0xca07,0x20bb,0x88a3,0x2251,0xa81,0x202d,0x205b,0x1a07,0x8119,0x6413,0x6105,0x820b,0x8715,0x1c0b,0xb003,0x307,0x147b,0x135,0x62a3,0x6c0b,0x14b3,0x5c05,0xd81,0x36d,0x8d3,0x8ba7,0xb25,0x4c5b,0x2867,0x242b,0x1237,0x4206,0xa0c3,0xa4f3,0x984b,0x8507,0x4529,0xf0d,0xb2b,0x2891,0x1a3b,0x234b,0x8d43,0x22e6,0x7245,0x1c77,0x825d,0x3487,0x60d6,0x5403,0x90e3,0xa43,0x6519,0x6169,0xc397,0x2285,0xc127,0x2c05,0x8871,0x5a0b,0x4e26,0x15af,0xf97,0x258b,0x463b,0x86c3,0x292f,0x9e3,0x2571,0x4ce5,0x81d5,0x459,0x40e2,0x5b6,0x4a33,0x837,0xa2a7,0xf4b]
  },
  ARUCO_4X4_1000: {
    nBits: 16,
    tau: null,
    codeList: [[181,50],[15,154],[51,45],[153,70],[84,158],[121,205],[158,46],[196,242],[254,218],[207,86],[249,145],[17,167],[14,183],[42,15],[36,177],[38,62],[70,101],[102,0],[108,94],[118,175],[134,139],[176,43],[204,213],[221,130],[254,71],[148,113],[172,228],[165,84],[33,35],[52,111],[68,21],[87,178],[158,207],[240,203],[8,174],[9,41],[24,117],[4,255],[13,246],[28,90],[23,24],[42,40],[50,140],[56,178],[36,232],[46,235],[45,63],[75,100],[80,46],[80,19],[81,148],[85,104],[93,65],[95,151],[104,1],[104,103],[97,36],[97,233],[107,18],[111,229],[103,223],[126,27],[128,160],[131,68],[139,162],[147,122],[132,108],[133,42],[133,156],[156,137],[159,161],[187,124],[188,4],[182,91],[191,200],[183,171],[202,31],[201,98],[217,88],[211,213],[204,152],[199,160],[197,55],[233,93],[249,37],[251,187],[238,42],[247,77],[53,117],[138,173],[118,23],[10,207],[6,75],[45,193],[73,216],[67,244],[79,54],[79,211],[105,228],[112,199],[122,110],[180,234],[237,79],[252,231],[254,166],[0,37],[0,67],[10,136],[10,134],[2,111],[0,28],[0,151],[8,55],[10,49],[9,198],[11,1],[9,251],[11,88],[16,130],[24,45],[16,120],[16,115],[18,116],[18,177],[26,249],[19,6],[12,14],[12,241],[4,51],[12,159],[14,242],[14,253],[7,76],[15,164],[7,47],[5,181],[15,145],[7,219],[30,228],[20,57],[29,128],[21,200],[31,139],[21,186],[29,177],[32,128],[40,233],[34,162],[40,83],[42,240],[34,247],[41,64],[33,70],[41,185],[43,156],[43,178],[56,202],[56,46],[48,7],[56,231],[58,73],[58,101],[50,93],[59,136],[57,29],[59,211],[38,71],[39,128],[47,170],[45,20],[37,222],[37,83],[47,119],[52,72],[60,168],[60,65],[52,13],[52,251],[54,154],[61,224],[53,106],[61,9],[61,237],[63,196],[63,108],[55,206],[61,92],[61,118],[55,176],[63,23],[63,255],[72,229],[66,104],[74,45],[65,96],[73,81],[65,221],[75,223],[88,79],[90,72],[88,22],[80,93],[90,250],[90,181],[81,35],[91,138],[89,25],[81,53],[76,105],[70,193],[78,11],[68,95],[78,89],[77,131],[77,125],[71,216],[71,115],[92,133],[94,68],[86,43],[92,187],[85,195],[95,110],[95,235],[93,18],[85,94],[98,112],[98,21],[97,194],[107,32],[99,69],[107,92],[107,91],[120,12],[122,207],[120,127],[121,128],[113,229],[113,116],[121,182],[113,211],[123,51],[100,106],[102,168],[110,167],[110,145],[101,34],[109,203],[103,141],[109,49],[126,128],[126,226],[126,141],[116,210],[124,50],[126,53],[117,171],[119,5],[127,43],[125,218],[127,146],[128,117],[128,243],[129,166],[137,237],[129,252],[152,166],[154,32],[145,67],[153,249],[145,147],[155,212],[132,9],[132,107],[134,196],[142,100],[134,26],[133,78],[141,203],[133,103],[133,175],[133,215],[135,179],[156,225],[156,242],[148,23],[149,0],[149,162],[157,35],[159,98],[157,82],[149,218],[160,197],[170,205],[162,216],[162,87],[169,61],[169,87],[171,82],[163,54],[163,89],[176,244],[184,18],[176,191],[178,157],[187,237],[185,114],[185,150],[164,195],[172,210],[174,177],[165,130],[175,101],[165,123],[175,250],[180,100],[188,98],[180,129],[182,160],[190,238],[190,13],[188,217],[190,248],[181,40],[183,9],[183,210],[192,234],[192,25],[192,253],[200,211],[202,90],[193,77],[201,180],[193,87],[195,152],[195,29],[216,128],[216,239],[218,43],[208,30],[209,5],[211,173],[219,167],[196,201],[204,120],[205,69],[197,11],[207,207],[220,172],[212,2],[220,99],[212,39],[212,245],[214,120],[222,184],[221,230],[213,93],[221,189],[223,29],[226,202],[234,107],[224,180],[226,56],[226,212],[227,34],[225,216],[240,3],[242,204],[248,246],[241,73],[243,234],[241,156],[249,245],[241,59],[236,141],[238,201],[230,15],[228,247],[231,96],[239,232],[237,178],[229,21],[239,209],[244,134],[252,1],[246,195],[244,124],[252,147],[245,66],[253,152],[245,61],[2,189],[0,225],[2,226],[2,174],[8,120],[0,116],[8,158],[8,209],[8,125],[10,50],[10,222],[2,81],[1,162],[3,128],[11,131],[11,75],[11,39],[11,239],[9,182],[9,89],[9,147],[11,248],[3,217],[3,241],[16,196],[24,171],[26,160],[26,4],[26,108],[26,174],[18,137],[16,23],[26,243],[25,64],[17,2],[17,43],[17,207],[27,34],[19,46],[17,21],[19,187],[12,32],[12,201],[12,220],[12,54],[6,20],[6,114],[13,97],[5,13],[13,143],[15,224],[15,73],[7,133],[5,144],[13,51],[15,150],[15,118],[20,96],[28,141],[20,218],[28,115],[30,148],[30,186],[22,217],[30,61],[22,251],[29,233],[29,254],[31,159],[40,139],[32,175],[34,14],[34,169],[42,141],[42,163],[42,239],[40,144],[40,59],[42,88],[34,51],[33,160],[33,2],[33,165],[33,199],[43,3],[35,103],[41,48],[41,210],[43,25],[43,155],[43,151],[56,40],[56,165],[58,134],[50,1],[56,159],[50,210],[58,153],[58,213],[57,232],[59,193],[51,67],[59,231],[49,154],[51,144],[59,158],[36,196],[44,74],[44,173],[44,207],[44,103],[38,234],[46,229],[44,112],[46,18],[46,209],[46,57],[37,100],[37,231],[47,204],[45,188],[45,113],[37,213],[37,155],[39,16],[47,124],[39,242],[39,58],[47,182],[39,211],[47,179],[39,31],[60,75],[54,192],[54,238],[62,233],[52,184],[60,20],[60,82],[52,114],[52,126],[52,191],[62,113],[62,83],[61,140],[53,162],[53,46],[53,45],[55,172],[53,112],[55,250],[63,241],[63,219],[72,196],[72,233],[74,194],[74,65],[66,235],[72,19],[74,216],[66,253],[74,23],[73,99],[67,110],[65,58],[73,177],[65,61],[75,146],[75,155],[67,63],[88,34],[80,170],[88,39],[82,200],[82,132],[82,10],[90,15],[88,152],[88,92],[80,219],[80,247],[90,244],[81,236],[81,66],[81,13],[91,3],[83,235],[81,118],[89,113],[81,147],[83,249],[91,179],[83,151],[76,76],[68,75],[76,35],[70,140],[78,39],[70,144],[78,212],[69,206],[69,229],[69,39],[79,193],[71,5],[69,52],[69,114],[92,200],[92,14],[84,235],[86,137],[86,67],[94,231],[92,112],[84,178],[94,121],[86,243],[93,163],[93,242],[85,29],[93,157],[87,252],[87,210],[95,115],[104,45],[104,195],[104,135],[106,74],[98,105],[96,185],[104,255],[106,220],[106,218],[106,62],[106,81],[106,49],[98,215],[97,204],[107,130],[107,227],[105,58],[97,158],[97,149],[97,117],[105,95],[105,55],[99,218],[112,2],[120,99],[112,79],[114,202],[122,173],[112,123],[122,20],[122,249],[122,211],[122,187],[121,226],[113,41],[123,103],[113,208],[121,57],[115,48],[115,185],[115,83],[115,255],[108,136],[100,9],[108,67],[102,6],[102,131],[100,176],[100,218],[110,159],[103,200],[111,238],[109,59],[111,210],[116,128],[124,171],[126,104],[126,2],[124,156],[116,54],[124,17],[126,222],[126,182],[118,219],[125,196],[125,138],[117,109],[119,136],[119,32],[119,65],[117,56],[117,190],[125,155],[119,87],[136,40],[128,172],[136,13],[136,103],[130,78],[138,161],[130,43],[128,24],[136,249],[128,157],[138,156],[130,49],[138,117],[130,151],[129,9],[129,235],[129,7],[139,40],[139,172],[131,46],[131,229],[129,80],[137,50],[139,122],[139,150],[131,125],[144,135],[154,252],[146,245],[145,170],[147,65],[147,37],[155,235],[153,52],[145,247],[155,218],[147,86],[132,66],[140,129],[140,79],[134,72],[134,166],[142,3],[134,227],[134,111],[142,175],[132,94],[132,119],[134,250],[142,30],[142,55],[135,10],[143,138],[143,38],[135,33],[135,13],[133,114],[135,62],[156,67],[158,97],[148,88],[148,248],[156,50],[148,118],[148,177],[148,221],[148,155],[156,219],[158,156],[158,210],[150,25],[158,177],[149,105],[159,109],[151,43],[149,182],[149,185],[157,61],[157,87],[168,236],[168,37],[162,172],[162,2],[170,102],[170,143],[170,231],[168,48],[168,122],[168,246],[168,147],[162,20],[170,52],[162,114],[170,242],[162,241],[161,64],[169,10],[161,38],[169,197],[169,207],[161,52],[169,18],[161,250],[171,152],[163,247],[176,6],[176,69],[184,141],[178,132],[184,240],[184,85],[178,118],[186,145],[178,113],[185,192],[185,66],[185,42],[179,140],[179,202],[187,102],[179,15],[177,218],[187,20],[187,246],[179,19],[164,104],[172,44],[172,161],[172,235],[172,199],[164,103],[166,192],[174,224],[166,35],[173,232],[165,204],[167,236],[173,124],[165,26],[165,145],[173,25],[165,151],[180,109],[190,203],[188,58],[188,245],[190,189],[190,243],[181,37],[181,143],[183,104],[191,228],[189,254],[189,157],[181,245],[181,243],[191,176],[183,90],[191,62],[183,57],[191,213],[183,29],[191,53],[183,127],[200,1],[192,165],[194,130],[200,189],[194,252],[202,145],[194,91],[201,68],[193,42],[195,192],[201,122],[193,185],[201,117],[193,247],[203,177],[208,108],[216,135],[208,175],[218,196],[210,12],[218,9],[208,48],[216,148],[208,58],[208,182],[208,117],[210,118],[218,93],[218,53],[210,23],[217,2],[211,232],[211,229],[209,154],[209,246],[209,81],[219,20],[211,62],[211,211],[196,96],[204,167],[198,66],[198,71],[206,231],[196,92],[204,29],[204,53],[198,188],[205,168],[197,12],[197,228],[197,194],[205,45],[205,89],[205,149],[197,147],[199,95],[212,197],[222,136],[214,36],[222,236],[214,226],[222,198],[222,35],[220,220],[220,26],[212,17],[222,84],[214,148],[222,157],[221,129],[213,165],[215,172],[215,102],[223,169],[213,220],[221,31],[223,240],[226,72],[226,232],[226,7],[224,93],[234,245],[235,38],[235,237],[225,82],[225,126],[233,219],[248,6],[240,238],[248,161],[250,0],[250,194],[240,155],[250,244],[250,60],[242,252],[242,189],[242,147],[241,96],[249,236],[241,70],[249,225],[243,72],[243,174],[243,193],[243,139],[243,167],[241,115],[241,151],[243,244],[251,50],[228,7],[230,77],[236,85],[237,192],[237,133],[239,162],[231,78],[229,213],[239,80],[244,34],[244,137],[244,41],[246,106],[254,11],[254,111],[244,149],[244,53],[244,31],[246,176],[245,232],[245,197],[253,35],[255,192],[247,204],[247,233],[245,188],[253,246],[245,217],[253,151],[253,63],[255,156],[255,90],[247,254],[255,17],[247,191]]
  },
  QCMCAM_4X4_232: {
    nBits: 16,
    tau: 2,
    codeList: [[63,255],[247,254],[247,191],[251,187],[115,255],[189,254],[183,127],[254,111],[253,246],[253,63],[254,218],[103,223],[252,231],[95,235],[187,237],[175,250],[190,238],[207,207],[221,189],[249,245],[63,219],[111,238],[126,222],[187,246],[190,189],[190,243],[191,62],[191,213],[235,237],[247,233],[253,151],[255,156],[255,90],[118,175],[254,71],[158,207],[95,151],[111,229],[187,124],[183,171],[247,77],[237,79],[254,166],[47,119],[61,237],[75,223],[95,110],[122,207],[120,127],[127,43],[125,218],[190,248],[216,239],[219,167],[221,230],[223,29],[248,246],[243,234],[228,247],[239,232],[239,209],[245,61],[29,254],[31,159],[59,231],[55,250],[63,241],[94,231],[87,252],[95,115],[104,255],[122,249],[122,187],[123,103],[110,159],[126,182],[118,219],[117,190],[125,155],[119,87],[155,235],[159,109],[163,247],[190,203],[188,245],[191,228],[189,157],[181,245],[181,243],[191,53],[206,231],[199,95],[222,236],[222,157],[223,169],[221,31],[223,240],[234,245],[233,219],[250,244],[242,252],[242,189],[249,236],[243,174],[243,167],[243,244],[247,204],[245,188],[245,217],[121,205],[207,86],[46,235],[45,63],[126,27],[182,91],[191,200],[211,213],[233,93],[79,211],[122,110],[14,253],[59,211],[52,251],[63,108],[55,206],[61,118],[63,23],[90,250],[77,125],[92,187],[107,91],[121,182],[123,51],[110,167],[109,203],[126,226],[126,141],[126,53],[117,171],[127,146],[153,249],[176,191],[175,101],[165,123],[188,217],[183,210],[211,173],[212,245],[222,184],[213,93],[234,107],[241,59],[238,201],[237,178],[246,195],[244,124],[252,147],[253,152],[11,239],[22,251],[42,239],[59,158],[47,124],[47,182],[47,179],[54,238],[62,233],[52,191],[83,235],[83,249],[91,179],[94,121],[86,243],[93,242],[93,157],[107,227],[105,95],[122,173],[122,211],[115,185],[109,59],[111,210],[124,171],[117,109],[154,252],[145,247],[155,218],[142,175],[156,219],[157,61],[157,87],[170,231],[169,207],[187,102],[172,235],[167,236],[173,124],[181,143],[191,176],[183,90],[183,57],[183,29],[193,247],[218,93],[211,229],[209,246],[211,62],[211,211],[222,198],[220,220],[215,172],[215,102],[213,220],[225,126],[240,238],[250,60],[249,225],[243,139],[241,115],[241,151],[251,50],[239,162],[231,78],[229,213],[246,106],[254,11],[244,31],[245,232],[245,197],[253,35],[255,192],[255,17]]
  },
  QCMCAM_4X4_589: {
    nBits: 16,
    tau: 2,
    codeList: [[63,255],[247,254],[247,191],[251,187],[115,255],[189,254],[183,127],[254,111],[253,246],[253,63],[254,218],[103,223],[252,231],[95,235],[187,237],[175,250],[190,238],[207,207],[221,189],[249,245],[63,219],[111,238],[126,222],[187,246],[190,189],[190,243],[191,62],[191,213],[235,237],[247,233],[253,151],[255,156],[255,90],[118,175],[254,71],[158,207],[95,151],[111,229],[187,124],[183,171],[247,77],[237,79],[254,166],[47,119],[61,237],[75,223],[95,110],[122,207],[120,127],[127,43],[125,218],[190,248],[216,239],[219,167],[221,230],[223,29],[248,246],[243,234],[228,247],[239,232],[239,209],[245,61],[29,254],[31,159],[59,231],[55,250],[63,241],[94,231],[87,252],[95,115],[104,255],[122,249],[122,187],[123,103],[110,159],[126,182],[118,219],[117,190],[125,155],[119,87],[155,235],[159,109],[163,247],[190,203],[188,245],[191,228],[189,157],[181,245],[181,243],[191,53],[206,231],[199,95],[222,236],[222,157],[223,169],[221,31],[223,240],[234,245],[233,219],[250,244],[242,252],[242,189],[249,236],[243,174],[243,167],[243,244],[247,204],[245,188],[245,217],[121,205],[207,86],[46,235],[45,63],[126,27],[182,91],[191,200],[211,213],[233,93],[79,211],[122,110],[14,253],[59,211],[52,251],[63,108],[55,206],[61,118],[63,23],[90,250],[77,125],[92,187],[107,91],[121,182],[123,51],[110,167],[109,203],[126,226],[126,141],[126,53],[117,171],[127,146],[153,249],[176,191],[175,101],[165,123],[188,217],[183,210],[211,173],[212,245],[222,184],[213,93],[234,107],[241,59],[238,201],[237,178],[246,195],[244,124],[252,147],[253,152],[11,239],[22,251],[42,239],[59,158],[47,124],[47,182],[47,179],[54,238],[62,233],[52,191],[83,235],[83,249],[91,179],[94,121],[86,243],[93,242],[93,157],[107,227],[105,95],[122,173],[122,211],[115,185],[109,59],[111,210],[124,171],[117,109],[154,252],[145,247],[155,218],[142,175],[156,219],[157,61],[157,87],[170,231],[169,207],[187,102],[172,235],[167,236],[173,124],[181,143],[191,176],[183,90],[183,57],[183,29],[193,247],[218,93],[211,229],[209,246],[211,62],[211,211],[222,198],[220,220],[215,172],[215,102],[213,220],[225,126],[240,238],[250,60],[249,225],[243,139],[241,115],[241,151],[251,50],[239,162],[231,78],[229,213],[246,106],[254,11],[244,31],[245,232],[245,197],[253,35],[255,192],[255,17],[158,46],[249,145],[14,183],[108,94],[204,213],[52,111],[87,178],[240,203],[4,255],[13,246],[147,122],[159,161],[202,31],[197,55],[249,37],[238,42],[53,117],[118,23],[79,54],[180,234],[9,251],[26,249],[7,219],[31,139],[34,247],[56,231],[47,170],[37,222],[63,196],[61,92],[90,181],[71,115],[85,94],[107,92],[113,229],[113,211],[103,141],[137,237],[155,212],[141,203],[133,175],[133,215],[135,179],[156,242],[159,98],[149,218],[170,205],[169,61],[169,87],[178,157],[185,114],[185,150],[174,177],[190,13],[192,253],[218,43],[220,172],[220,99],[214,120],[242,204],[241,156],[236,141],[230,15],[26,243],[19,187],[15,118],[30,186],[30,61],[29,233],[43,155],[43,151],[56,159],[58,213],[44,207],[46,229],[37,231],[47,204],[45,188],[39,242],[39,211],[39,31],[52,126],[62,113],[62,83],[55,172],[66,253],[75,155],[67,63],[80,247],[90,244],[83,151],[84,235],[93,163],[87,210],[106,220],[106,218],[106,62],[98,215],[105,55],[99,218],[112,123],[121,226],[121,57],[115,83],[126,104],[124,156],[125,196],[125,138],[139,122],[131,125],[146,245],[134,111],[134,250],[142,55],[135,62],[148,221],[158,156],[158,210],[158,177],[151,43],[149,182],[149,185],[170,143],[168,246],[170,242],[161,250],[178,118],[179,202],[179,15],[177,218],[172,199],[173,232],[165,151],[180,109],[188,58],[183,104],[200,189],[194,252],[201,122],[201,117],[203,177],[208,175],[210,118],[218,53],[211,232],[204,167],[198,188],[205,45],[205,89],[205,149],[214,226],[222,35],[222,84],[213,165],[235,38],[250,194],[240,155],[242,147],[243,193],[230,77],[236,85],[237,133],[239,80],[244,149],[244,53],[246,176], [181,50],[15,154],[51,45],[84,158],[196,242],[38,62],[221,130],[172,228],[104,103],[97,233],[217,88],[138,173],[10,207],[67,244],[105,228],[112,199],[12,159],[14,242],[7,47],[30,228],[21,186],[29,177],[41,185],[43,156],[43,178],[58,101],[50,93],[57,29],[54,154],[61,224],[53,106],[55,176],[65,221],[88,79],[91,138],[68,95],[78,89],[71,216],[86,43],[85,195],[113,116],[110,145],[109,49],[116,210],[124,50],[119,5],[129,252],[133,103],[156,225],[157,35],[157,82],[162,87],[171,82],[163,54],[163,89],[176,244],[172,210],[188,98],[183,9],[200,211],[202,90],[201,180],[193,87],[195,29],[204,120],[205,69],[212,39],[226,202],[226,212],[225,216],[241,73],[231,96],[229,21],[244,134],[245,66],[10,222],[11,248],[26,174],[17,207],[13,143],[15,150],[28,115],[22,217],[35,103],[58,153],[57,232],[59,193],[44,173],[44,103],[38,234],[46,209],[46,57],[45,113],[37,213],[37,155],[39,58],[60,75],[61,140],[53,46],[53,45],[66,235],[67,110],[90,15],[80,219],[81,236],[81,118],[89,113],[78,39],[78,212],[69,206],[69,229],[79,193],[85,29],[105,58],[97,158],[97,117],[120,99],[112,79],[114,202],[100,218],[103,200],[116,54],[119,136],[119,65],[117,56],[136,249],[138,117],[129,235],[139,172],[131,229],[139,150],[147,86],[140,79],[134,227],[132,119],[142,30],[143,138],[143,38],[158,97],[148,248],[148,118],[148,155],[149,105],[168,236],[170,102],[168,122],[162,241],[169,197],[171,152],[184,141],[184,240],[184,85],[186,145],[178,113],[185,42],[179,140],[187,20],[179,19],[164,103],[174,224],[165,204],[173,25],[181,37],[194,91],[193,185],[216,135],[218,196],[208,182],[208,117],[210,23],[209,154],[219,20],[198,71],[204,29],[204,53],[205,168],[197,228],[197,147],[212,197],[222,136],[220,26],[214,148],[221,129],[226,232],[224,93],[248,161],[241,70],[243,72],[237,192],[244,137],[244,41]]
  },
  QCMCAM_4X4_157h3: {
    nBits: 16,
    tau: 3,
    codeList:[47103,18431,56687,32679,62383,12255,14847,59199,32367,62175,44983,61823,43647,46791,51519,15987,27319,7087,28431,36087,44487,28055,55751,36711,52647,23735,53991,48159,30879,20406,25727,50647,25439,7895,41463,22111,15303,31443,33743,34173,42159,20195,19317,13531,39603,52779,3647,6781,34427,46187,35751,42227,7287,50071,5551,3991,22631,9527,34203,36959,9171,18341,49515,3279,12471,44299,40131,36487,39141,447,3569,10583,9907,55311,9019,13027,31365,51287,12879,35733,18315,27971,24935,34975,30215,4587,42071,11925,4767,21647,45651,50759,57615,3926,34723,19335,9462,20903,27207,26403,10119,9831,12051,20695,17743,27701,27537,29741,5243,19547,6715,17979,10543,19685,41639,3915,10661,16943,7431,25797,37927,2171,5675,247,32879,51719,8379,34581,25251,27659,5299,877,10343,4663,38987,3853,2859,9035,36163,8934,29253,33373,13447,24790,37091,25881,24937,49447,23051,20006,9611,34499,2531,9585,33237,1462,18995]
  }
}

AR.Dictionary = function (dicName) {
  this.codes = {}
  this.codeList = []
  this.tau = 0
  this._initialize(dicName)
};

AR.Dictionary.prototype._initialize = function (dicName) {
  this.codes = {}
  this.codeList = []
  this.tau = 0
  this.nBits = 0
  this.markSize = 0
  this.dicName = dicName
  var dictionary = AR.DICTIONARIES[dicName]
  if (!dictionary)
    throw 'The dictionary "' + dicName + '" is not recognized.'
  
  this.nBits = dictionary.nBits
  this.markSize = Math.sqrt(dictionary.nBits) + 2
  for (var i = 0; i < dictionary.codeList.length; i++) {
    var code = null
    if (typeof dictionary.codeList[i] === 'number')
      code = this._hex2bin(dictionary.codeList[i], dictionary.nBits)
    if (typeof dictionary.codeList[i] === 'string')
      code = this._hex2bin(parseInt(dictionary.codeList[i], 16), dictionary.nBits)
    if (Array.isArray(dictionary.codeList[i])) 
      code = this._bytes2bin(dictionary.codeList[i], dictionary.nBits)
    if (code === null) 
      throw 'Invalid code ' + i + ' in dictionary ' + dicName + ': ' + JSON.stringify(dictionary.codeList[i])
    if (code.length != dictionary.nBits)
      throw 'The code ' + i + ' in dictionary ' + dicName + ' is not ' +  dictionary.nBits + ' bits long but ' + code.length + ': ' + code
    this.codeList.push(code)
    this.codes[code] = {
      id: i
    }
  }
  this.tau = dictionary.tau || this._calculateTau()
  console.log(this.tau)
};

AR.Dictionary.prototype.find = function (bits) {
  var val = '',
    i, j
  for (i = 0; i < bits.length; i++) {
    var bitRow = bits[i]
    for (j = 0; j < bitRow.length; j++) {
      val += bitRow[j]
    }
  }
  var minFound = this.codes[val]
  if (minFound)
    return {
      id: minFound.id,
      distance: 0
    }

  for (i = 0; i < this.codeList.length; i++) {
    var code = this.codeList[i]
    var distance = this._hammingDistance(val, code)
    if (this._hammingDistance(val, code) < this.tau) {
      if (!minFound || minFound.distance > distance) {
        minFound = {
          id: this.codes[code].id,
          distance: distance
        }
      }
    }
  }
  return minFound
};

AR.Dictionary.prototype._hex2bin = function (hex, nBits) {
  return hex.toString(2).padStart(nBits, '0')
};

AR.Dictionary.prototype._bytes2bin = function (byteList, nBits) {
  var bits = '', byte
  for (byte of byteList) {
    bits += byte.toString(2).padStart(bits.length + 8 > nBits ? nBits - bits.length : 8, '0')
  }
  return bits
};

AR.Dictionary.prototype._hammingDistance = function (str1, str2) {
  if (str1.length != str2.length)
    throw 'Hamming distance calculation require inputs of the same length'
  var distance = 0,
    i
  for (i = 0; i < str1.length; i++)
    if (str1[i] !== str2[i])
      distance += 1
  return distance
};

AR.Dictionary.prototype._calculateTau = function () {
  var tau = Number.MAX_VALUE
  for(var i = 0; i < this.codeList.length; i++)
    for(var j = i + 1; j < this.codeList.length; j++) {
      var distance = this._hammingDistance(this.codeList[i], this.codeList[j])
      tau = distance < tau ? distance : tau
    }
  return tau
};

AR.Dictionary.prototype.generateSVG = function (id) {
  var code = this.codeList[id]
  if (code == null)
    throw 'The id "' + id + '" is not valid for the dictionary "' + this.dicName + '". ID must be between 0 and ' + (this.codeList.length - 1) + ' included.'
  var size = this.markSize - 2
  var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + (size + 4) + ' ' + (size + 4) + '">'
  svg += '<rect x="0" y="0" width="' + (size + 4) + '" height="' + (size + 4) + '" fill="white"/>'
  svg += '<rect x="1" y="1" width="' + (size + 2) + '" height="' + (size + 2) + '" fill="black"/>'
  for(var y = 0; y < size; y++) {
    for(var x = 0; x < size; x++) {
      if (code[y * size + x] == '1') 
        svg += '<rect x="' + (x + 2) + '" y="' + (y + 2) + '" width="1" height="1" fill="white"/>'
    }
  }
  svg += '</svg>'
  return svg
};

AR.Dictionary.prototype.generateCANVAS = function (id, dimension) {
  const code = this.codeList[id]
  if (dimension === undefined) dimension = 200
  if (code == null) {
    throw 'The id "' + id + '" is not valid for the dictionary "' + this.dicName + '". ID must be between 0 and ' + (this.codeList.length - 1) + ' included.'
  }
  const size = this.markSize - 2
  const canvas = document.createElement('canvas')
  canvas.width = dimension
  canvas.height = dimension
  const unit = dimension / (size + 4)
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, dimension, dimension)
  ctx.fillStyle = 'black'
  ctx.fillRect(unit, unit, unit * (size + 2), unit * (size + 2))
  ctx.fillStyle = 'white'
  let whites = 0
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (code[y * size + x] === '1') {
        ctx.fillRect(unit * (x + 2), unit * (y + 2), unit, unit)
        whites++
      }
    }
  }
  return [canvas, whites]
}

AR.Marker = function (id, corners, hammingDistance) {
  this.id = id
  this.corners = corners
  this.hammingDistance = hammingDistance
};

AR.Detector = function (config) {
  config = config || {}
  this.grey = new CV.Image()
  this.thres = new CV.Image()
  this.homography = new CV.Image()
  this.binary = []
  this.contours = []
  this.polys = []
  this.candidates = []
  config.dictionaryName = config.dictionaryName || 'ARUCO_MIP_16h3'
  this.dictionary = new AR.Dictionary(config.dictionaryName)
  this.dictionary.tau = config.maxHammingDistance != null ? config.maxHammingDistance : this.dictionary.tau
};

AR.Detector.prototype.detectImage = function (width, height, data) {
  return this.detect({
    width: width,
    height: height,
    data: data
  })
};

AR.Detector.prototype.detectStreamInit = function (width, height, callback) {
  this.streamConfig = {}
  this.streamConfig.width = width
  this.streamConfig.height = height
  this.streamConfig.imageSize = width * height * 4 //provided image must be a sequence of rgba bytes (4 bytes represent a pixel)
  this.streamConfig.index = 0
  this.streamConfig.imageData = new Uint8ClampedArray(this.streamConfig.imageSize)
  this.streamConfig.callback = callback || function (image, markerList) {}
};

//accept data chunks of different sizes
AR.Detector.prototype.detectStream = function (data) {
  for (var i = 0; i < data.length; i++) {
    this.streamConfig.imageData[this.streamConfig.index] = data[i]
    this.streamConfig.index = (this.streamConfig.index + 1) % this.streamConfig.imageSize
    if (this.streamConfig.index == 0) {
      var image = {
        width: this.streamConfig.width,
        height: this.streamConfig.height,
        data: this.streamConfig.imageData
      }
      var markerList = this.detect(image)
      this.streamConfig.callback(image, markerList)
    }
  }
}

AR.Detector.prototype.detectMJPEGStreamInit = function (width, height, callback, decoderFn) {
  this.mjpeg = {
    decoderFn: decoderFn,
    chunks: [],
    SOI: [0xff, 0xd8],
    EOI: [0xff, 0xd9]
  }
  this.detectStreamInit(width, height, callback)
};

AR.Detector.prototype.detectMJPEGStream = function (chunk) {
  var eoiPos = chunk.findIndex(function (element, index, array) {
    return this.mjpeg.EOI[0] == element && array.length > index + 1 && this.mjpeg.EOI[1] == array[index + 1]
  })
  var soiPos = chunk.findIndex(function (element, index, array) {
    return this.mjpeg.SOI[0] == element && array.length > index + 1 && this.mjpeg.SOI[1] == array[index + 1]
  })

  if (eoiPos === -1) {
    this.mjpeg.chunks.push(chunk)
  } else {
    var part1 = chunk.slice(0, eoiPos + 2)
    if (part1.length) {
      this.mjpeg.chunks.push(part1)
    }
    if (this.mjpeg.chunks.length) {
      var jpegImage = this.mjpeg.chunks.flat()
      var rgba = this.mjpeg.decoderFn(jpegImage)
      this.detectStream(rgba)
    }
    this.mjpeg.chunks = []
  }
  if (soiPos > -1) {
    this.mjpeg.chunks = []
    this.mjpeg.chunks.push(chunk.slice(soiPos))
  }
}

AR.Detector.prototype.detect = function (image) {
  CV.grayscale(image, this.grey)
  CV.adaptiveThreshold(this.grey, this.thres, 2, 7)

  this.contours = CV.findContours(this.thres, this.binary)
  //Scale Fix: https://stackoverflow.com/questions/35936397/marker-detection-on-paper-sheet-using-javascript
  //this.candidates = this.findCandidates(this.contours, image.width * 0.20, 0.05, 10);
  this.candidates = this.findCandidates(this.contours, image.width * 0.01, 0.05, 10)
  this.candidates = this.clockwiseCorners(this.candidates)
  this.candidates = this.notTooNear(this.candidates, 10)

  return this.findMarkers(this.grey, this.candidates, 49)
};

AR.Detector.prototype.findCandidates = function (contours, minSize, epsilon, minLength) {
  var candidates = [],
    len = contours.length,
    contour, poly, i

  this.polys = []

  for (i = 0; i < len; ++i) {
    contour = contours[i]

    if (contour.length >= minSize) {
      poly = CV.approxPolyDP(contour, contour.length * epsilon)

      this.polys.push(poly)

      if ((4 === poly.length) && (CV.isContourConvex(poly))) {

        if (CV.minEdgeLength(poly) >= minLength) {
          candidates.push(poly)
        }
      }
    }
  }

  return candidates
};

AR.Detector.prototype.clockwiseCorners = function (candidates) {
  var len = candidates.length,
    dx1, dx2, dy1, dy2, swap, i

  for (i = 0; i < len; ++i) {
    dx1 = candidates[i][1].x - candidates[i][0].x
    dy1 = candidates[i][1].y - candidates[i][0].y
    dx2 = candidates[i][2].x - candidates[i][0].x
    dy2 = candidates[i][2].y - candidates[i][0].y

    if ((dx1 * dy2 - dy1 * dx2) < 0) {
      swap = candidates[i][1]
      candidates[i][1] = candidates[i][3]
      candidates[i][3] = swap
    }
  }

  return candidates
};

AR.Detector.prototype.notTooNear = function (candidates, minDist) {
  var notTooNear = [],
    len = candidates.length,
    dist, dx, dy, i, j, k

  for (i = 0; i < len; ++i) {

    for (j = i + 1; j < len; ++j) {
      dist = 0

      for (k = 0; k < 4; ++k) {
        dx = candidates[i][k].x - candidates[j][k].x
        dy = candidates[i][k].y - candidates[j][k].y

        dist += dx * dx + dy * dy
      }

      if ((dist / 4) < (minDist * minDist)) {

        if (CV.perimeter(candidates[i]) < CV.perimeter(candidates[j])) {
          candidates[i].tooNear = true
        } else {
          candidates[j].tooNear = true
        }
      }
    }
  }

  for (i = 0; i < len; ++i) {
    if (!candidates[i].tooNear) {
      notTooNear.push(candidates[i])
    }
  }

  return notTooNear
};

AR.Detector.prototype.findMarkers = function (imageSrc, candidates, warpSize) {
  var markers = [],
    len = candidates.length,
    candidate, marker, i

  for (i = 0; i < len; ++i) {
    candidate = candidates[i]

    CV.warp(imageSrc, this.homography, candidate, warpSize)

    CV.threshold(this.homography, this.homography, CV.otsu(this.homography))

    marker = this.getMarker(this.homography, candidate)
    if (marker) {
      markers.push(marker)
    }
  }

  return markers
};

AR.Detector.prototype.getMarker = function (imageSrc, candidate) {
  var markSize = this.dictionary.markSize
  var width = (imageSrc.width / markSize) >>> 0,
    minZero = (width * width) >> 1,
    bits = [],
    rotations = [],
    square, inc, i, j

  for (i = 0; i < markSize; ++i) {
    inc = (0 === i || (markSize - 1) === i) ? 1 : (markSize - 1)

    for (j = 0; j < markSize; j += inc) {
      square = {
        x: j * width,
        y: i * width,
        width: width,
        height: width
      }
      if (CV.countNonZero(imageSrc, square) > minZero) {
        return null
      }
    }
  }

  for (i = 0; i < markSize - 2; ++i) {
    bits[i] = []

    for (j = 0; j < markSize - 2; ++j) {
      square = {
        x: (j + 1) * width,
        y: (i + 1) * width,
        width: width,
        height: width
      }

      bits[i][j] = CV.countNonZero(imageSrc, square) > minZero ? 1 : 0
    }
  }

  rotations[0] = bits

  var foundMin = null
  var rot = 0
  for (i = 0; i < 4; i++) {
    var found = this.dictionary.find(rotations[i])
    if (found && (foundMin === null || found.distance < foundMin.distance)) {
      foundMin = found
      rot = i
      if (foundMin.distance === 0)
        break
    }
    rotations[i + 1] = this.rotate(rotations[i])
  }

  if (foundMin)
    return new AR.Marker(foundMin.id, this.rotate2(candidate, 4 - rot), foundMin.distance)

  return null
};

AR.Detector.prototype.rotate = function (src) {
  var dst = [],
    len = src.length,
    i, j

  for (i = 0; i < len; ++i) {
    dst[i] = []
    for (j = 0; j < src[i].length; ++j) {
      dst[i][j] = src[src[i].length - j - 1][i]
    }
  }

  return dst
};

AR.Detector.prototype.rotate2 = function (src, rotation) {
  var dst = [],
    len = src.length,
    i

  for (i = 0; i < len; ++i) {
    dst[i] = src[(rotation + i) % len]
  }

  return dst
};
export default AR
