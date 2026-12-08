#!/usr/bin/env node
// Generate original Beast Royale sounds with ElevenLabs. No credentials are
// stored here or in assets. The key can be provided via environment or an
// explicitly supplied ignored environment file.
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const OUT=path.join(ROOT,'client/assets/menagerie/audio');
const arg=name=>{const i=process.argv.indexOf(name);return i>=0?process.argv[i+1]:undefined};
let KEY=process.env.ELEVENLABS_API_KEY;
if(!KEY&&arg('--key-file')){
 const file=await fs.readFile(arg('--key-file'),'utf8');
 KEY=file.match(/^ELEVENLABS_API_KEY=["']?([^"'\r\n]+)/m)?.[1]?.trim();
}
if(!KEY)throw Error('ElevenLabs key is not configured');
const API='https://api.elevenlabs.io';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BUDGET=Number(arg('--budget')??70000);
const base='Original stylized fantasy action game SFX, close and dry, punchy transients, crisp layers, no human speech, no music, no ambient bed, no gore, designed for repeated mobile gameplay. ';
const beasts={
 rock_tortoise:['Ironback living stone titan','deep granite grinding growl and compact double stone fist thump','huge heavy rolling boulder rumble rising into a crystalline seismic ground slam','solid stone plate locking and resonant shield thud','deep gravelly grunt and stone clack','low weary rock monster groan and heavy soft stone body collapse','one heavy rocky paw footfall crunch'],
 honk_goose:['Stormtalon griffin storm beast','sharp raptor chirrup, beak snap and feather swipe','commanding griffin roar with rushing air and crackling thunder ripple','fast feather flurry and gusty airy sidestep','short high griffin squawk and soft impact','descending exhausted griffin cry, feathers settle','one taloned footstep, soft feather rustle'],
 stretchy_ferret:['Riftstalker void cat-drake','quick feline rasp, claw whoosh and magical violet flick','swift ghostly vacuum lunge, sharp creature snarl and eerie void release','fast muffled phase-shift zip, shadow swallow','short strained feline yelp with airy pop','soft fading shadow-cat growl and magical vanish','one soft stealthy padded claw footstep'],
 boom_frog:['Embermaw magma drake','gruff drake bark, fiery jaw snap and crackle','leaping monster roar, molten eruption, deep fiery burst and ember tails','basalt armour settles, hot stone hiss and firm block','cartoon drake grunt, warm ember hiss','exhausted low-dragon rumble, heavy soft landing and cooling embers','one sturdy claw footstep with tiny ember crackle'],
 punch_crab:['Ruinclaw chitin siege beast','hard chitin clack and massive claw snap, sharp creature rasp','huge double crusher claw clamp with resonant armoured throw thump','two chitin shells interlock with hard click and shield thunk','short scratchy monster grunt and shell tap','low tired chitin creature chitter and shell settling','single shell-clad arthropod step, crisp clack'],
 lantern_moth:['Moonwing fae-dragon','small otherworldly chirp and silvery magical projectile zip','lunar wing flare, shimmering illusory decoy pulse and flutter','soft shimmering moon veil whoosh and glassy chime','short ethereal startled chirp, tiny glimmer','gentle fading ethereal creature trill and wing settle','light fluttering wingbeat with airy tap'],
 bramble_boar:['Bramblehorn forest guardian','powerful wood horn scrape, snort and broad thump','charging mossy guardian bellow, rapid heavy hoofbeats into wooden thorn impact','roots grip ground with woody creak and low thud','short low forest creature snort and bark crack','low exhausted forest guardian rumble, soft foliage and wood settle','one heavy mossy hoof crunch'],
 ink_otter:['Inkfang abyssal drake','wet fin lash, sharp aquatic chirrup and splashy swipe','slippery ink cloud jet with fluid dash and dark watery splash','fast slippery watery skid and bubble zip','short watery creature grunt and splashy tap','fading aquatic drake groan, low bubbly ripple','single soft webbed paw footstep and wet flick'],
 frost_wyrm:['Frostfang ice wyrm','sharp cold drake hiss, needle-like ice projectile and crackle','majestic icy wyrm roar, wide crystalline frost wind and freezing shimmer','ice plates snap together with glassy crack and shield ring','short glacier drake gasp and tiny ice splinter','weary cold drake sigh and crystalline settling','one crisp icy claw step with snow crunch'],
 thunder_ram:['Thunderhorn thunder ram','deep ram grunt, quick hoof rush and horn impact','powerful ram bellow, rapid chain of electrical thunder zaps and resonant bass','electric ward charging and metallic horn ring','short ram grunt and hard brass tap','low exhausted ram bleat, hooves and plate settle','one heavy hoof thud with metallic jingle'],
 sand_scorpion:['Dunesting desert scorpion siege beast','crisp chitin stinger thrust, dry hiss and snap','tail stinger strikes down, toxic magical hiss and sandy bubbling pool','quick burrowing sandy scrape and disappearing crunch','short dry chitin hiss and shell clack','tired low scorpion creature rattle, sand sweep','single agile chitin footstep on grit'],
 jade_serpent:['Jadecoil jade serpent-drake','sinuous reptile hiss, swift tail lash and jade chime','powerful serpent hiss, spiraling magical constriction whoosh pulling inward','fast slithering silk-like swish and airy jade shimmer','sharp reptilian gasp and soft scale scrape','slow tired serpent hiss and scales settling','one light reptilian claw step with scale brush'],
 crystal_drake:['Prismback crystal geode drake','deep crystal drake growl and heavy glassy shard launch','huge multitone crystal burst, prismatic sharp shards ringing outward and bass impact','resonant crystal refraction shield clink and shimmer','low drake grunt with crystalline clack','tired bass drake sigh and crystal ringing fade','one heavy crystalline paw footstep with glassy clink'],
 ash_phoenix:['Ashwing phoenix','bright raptor cry, fiery feather dart and crisp flame flick','booming winged phoenix screech, rushing dive and explosive fire-feather landing','fast airy wing swoosh, bright flame flutter','short sharp firebird chirp and feather flap','descending weary phoenix cry, fading ember feathers','one light talon step and feather flick'],
 lunar_wolf:['Nightfang lunar wolf','quick wolf snarl, claw slash and crescent shimmer','short majestic wolf howl with charged lunar pulse and mysterious echo','fast lunar dash, soft shadow zip and wolf pant','short wolf yelp and claw scrape','low exhausted wolf whine and soft padded landing','one quick padded wolf footfall, soft claws'],
 mire_golem:['Mireborn swamp golem','low bog monster growl, broad muddy stone fist slam and wet thud','massive swamp golem bellow, muddy gravity vortex sucking inward and rumbling ground','mudstone arms plant, rootlike thud and wet crack','deep gruff bog grunt and muddy impact','low tired golem sigh, heavy mossy body settles','single heavy marshy stone footstep and wet squish']
};
const cues=[['attack',.65],['signature',1.55],['guard',.65],['hurt',.55],['ko',1.15],['step',.5]];
const jobs=[];
for(const [id,parts] of Object.entries(beasts))cues.forEach(([cue,d],i)=>jobs.push({file:'beasts/'+id+'-'+cue,prompt:base+parts[0]+': '+parts[i+1]+'. One clear event; immediate onset, short clean tail.',duration:d}));
const shared={
 combo:['a powerful combo finisher, rapid layered impact with a bright rising heroic metallic chime and satisfying low thud',.85],
 clash:['two fantasy magical strikes collide at once in a sharp metallic-crystal clash, sparks and brief resonant ring',.8],
 parry:['perfect timed magic parry, crisp shield clang and bright snappy success chime',.65],
 counter:['decisive counter strike, compact forceful magical impact and sharp bright accent',.65],
 impact:['solid stylized fantasy combat impact, deep thump and crisp transient, no vocal or gore',.5],
 object_pick:['small wooden object lifted, tactile clink and soft pickup pop',.5],
 object_throw:['quick fantasy object whipping through air, short swish',.55],
 object_break:['wooden cask or crate smashing with stylized splinters, chunky impact then quick tail',.7],
 zone:['urgent distant magical alarm, low horn pulse and rising warning shimmer, short clean cue',1.1],
 loot:['small radiant gemstone pickup, satisfying bright chime and magical twinkle',.6],
 heal:['gentle ascending magical healing chime with warm airy shimmer',.75],
 levelup:['heroic level up, concise two-note brass and sparkling crystal ascent, triumphant game cue',1.2],
 cache:['fantasy objective cache announced, mystical bell and short rising beacon pulse',1.2],
 claim:['golden cache claimed, warm triumphant magical chime and treasure shimmer',1.0],
 victory:['short heroic original fantasy victory fanfare, soaring brass and drums, triumphant instrumental',2.6],
 defeat:['short dignified descending fantasy defeat sting, low strings and soft bell, no vocals',1.7],
 start:['battle royale opening gong with powerful warm brass boom and brief rhythmic drum flourish',1.3],
};
for(const [id,[text,duration]] of Object.entries(shared))jobs.push({file:'shared/'+id,prompt:base+text+'. One clear event, short clean tail.',duration});
const tracks=[
 ['music/zoo','A premium original orchestral action game instrumental for an enchanted abandoned fantasy beast zoo. Energetic adventurous 116 BPM groove with deep cinematic hand drums, woody marimba and bamboo flute motifs, agile pizzicato strings, rich low strings, heroic rising brass accents, subtle jungle-like percussion but no literal ambient sound. Mystery and motion, warm and exciting not cartoon slapstick. Compact memorable melody and rhythmic loop; starts promptly, constant momentum, clean loop-friendly final bars, no voices.',60000],
 ['music/zoo-finale','Original instrumental final showdown version of an enchanted fantasy beast zoo arena, intense 145 BPM cinematic adventure percussion, pounding toms, urgent staccato strings, heroic brass, rhythmic wooden marimba motif, exciting escalating but not horror. Sustained combat energy, clean mix with room for SFX, loop-friendly, no vocals.',45000],
 ['music/prison','Original cinematic instrumental for a dark fantasy stone prison and quarry breakout arena. Driving 110 BPM asymmetric heavy drums and clanking metallic percussion, low cello ostinato, dramatic horns and mysterious plucked strings, determined heroic minor-key melody. Suspenseful and adventurous with a powerful groove, not grim horror, loop-friendly constant motion, no vocals.',60000],
 ['music/prison-finale','Original instrumental dramatic prison breakout final showdown, driving 142 BPM war drums, stone-and-metal percussion, urgent cello ostinato, powerful brass fanfare and rising strings, exhilarating high-stakes fantasy game climax, steady pulse and loop-friendly last phrase, no vocals.',45000],
];
for(const [file,prompt,ms] of tracks)jobs.push({file,prompt,ms});
async function usage(){
 const r=await fetch(API+'/v1/user/subscription',{headers:{'xi-api-key':KEY}});if(!r.ok)throw Error('Subscription check HTTP '+r.status);
 const d=await r.json();return {used:d.character_count,remaining:d.character_limit-d.character_count};
}
const initial=await usage();let billed=0,stop=false,done=0,fail=0;
console.log('Start credit count',initial.used,'remaining',initial.remaining,'budget',BUDGET,'jobs',jobs.length);
if(initial.remaining<Math.min(BUDGET,10000))throw Error('Not enough included credits for generation');
async function generate(job){
 if(stop)return;
 const dest=path.join(OUT,job.file+'.mp3');
 try{const st=await fs.stat(dest);if(st.size>800){done++;return}}catch{}
 if(billed>=BUDGET){stop=true;return;}
 const music=!!job.ms;
 const endpoint=music?'/v1/music':'/v1/sound-generation';
 const payload=music?{prompt:job.prompt,music_length_ms:job.ms,force_instrumental:true,model_id:'music_v2_5'}:{text:job.prompt,duration_seconds:job.duration,prompt_influence:.72,model_id:'eleven_text_to_sound_v3'};
 let response;
 for(let i=0;i<3;i++){
   response=await fetch(API+endpoint+'?output_format=mp3_44100_128',{method:'POST',headers:{'xi-api-key':KEY,'Content-Type':'application/json',Accept:'audio/mpeg'},body:JSON.stringify(payload),signal:AbortSignal.timeout(music?240000:85000)});
   if(response.ok||![429,502,503,504].includes(response.status))break;
   await response.text().catch(()=>{});await sleep(1800*(i+1));
 }
 if(!response?.ok){fail++; console.log('FAILED',job.file,'HTTP',response?.status);return;}
 const data=Buffer.from(await response.arrayBuffer());
 if(data.length<800){fail++;console.log('FAILED',job.file,'short response');return;}
 await fs.mkdir(path.dirname(dest),{recursive:true});await fs.writeFile(dest,data);
 billed+=Number(response.headers.get('character-cost')??0);done++;
 console.log('OK',job.file,Math.round(data.length/1024)+'KB','cost header total',billed);
}
const effects=jobs.filter(j=>!j.ms),music=jobs.filter(j=>j.ms);
let idx=0;
await Promise.all(Array.from({length:4},async()=>{while(idx<effects.length&&!stop){const job=effects[idx++];try{await generate(job);}catch(e){fail++;console.log('FAILED',job.file,e.name);}}}));
let checkpoint=await usage();billed=Math.max(billed,checkpoint.used-initial.used);console.log('Effects checkpoint',checkpoint.used,'spent',billed);
for(const job of music){
 if(billed>=BUDGET||checkpoint.remaining<8000){stop=true;break;}
 try{await generate(job)}catch(e){fail++;console.log('FAILED',job.file,e.name);}
 checkpoint=await usage();billed=Math.max(billed,checkpoint.used-initial.used);console.log('Music checkpoint',checkpoint.used,'spent',billed);
}
console.log(JSON.stringify({done,fail,stopped:stop,creditsUsed:checkpoint.used-initial.used,remaining:checkpoint.remaining}));
if(fail||stop)process.exitCode=1;
