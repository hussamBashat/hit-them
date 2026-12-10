#!/usr/bin/env bash
# يعيد توليد ملفات الصوت. التشغيل من داخل مجلد CC0-Public-Domain-Sounds
set -euo pipefail
OUT=/home/claude/darbha/assets/sfx
c(){ # name input maxsec
  ffmpeg -v error -y -i "$2" -t "$3" -ac 1 -ar 44100 -af "silenceremove=start_periods=1:start_threshold=-42dB,afade=t=out:st=$(python3 -c "print(max(0,$3-0.08))"):d=0.08,highpass=f=30" /tmp/_s.wav
  peak=$(ffmpeg -i /tmp/_s.wav -af volumedetect -f null - 2>&1 | sed -n 's/.*max_volume: \(.*\) dB/\1/p')
  gain=$(python3 -c "print(-1.5-($peak))")
  ffmpeg -v error -y -i /tmp/_s.wav -af "volume=${gain}dB" -c:a libmp3lame -b:a 80k "$OUT/$1.mp3"
}
K=kenney_impactsounds; [ -d "$K/Audio" ] && K=$K/Audio
for i in 0 1 2 3; do c punch$i $K/impactPunch_medium_00$i.ogg 0.6; done
for i in 0 1 2; do c heavy$i $K/impactPunch_heavy_00$i.ogg 0.7; c body$i $K/impactSoft_heavy_00$i.ogg 0.6; c tink$i $K/impactPlate_light_00$i.ogg 0.35; c crack$i $K/impactWood_light_00$i.ogg 0.4; done
M="Micro Pack - CaptSubtle - Melon"; W="Micro Pack - Organic Wooshes"
for i in 1 2 3; do c slap$((i-1)) "$M/Slap the Melon $i.wav" 0.5; c whoosh$((i-1)) "$W/Swish $i.wav" 0.45; done
P=warfork-cc0/sounds/players/male
c pain0 $P/pain25.ogg 0.6; c pain1 $P/pain50.ogg 0.6; c pain2 $P/pain75.ogg 0.6; c pain3 $P/pain100.ogg 0.75
c oof ../ghost-editor/library/sfx/cc0-oof-voice.wav 0.4; c ohno ../ghost-editor/library/sfx/cc0-oh-no-voice.wav 1.5
c scream $P/death.ogg 1.1; c gasp $P/gasp.ogg 1.55
c splat0 40-cc0-water-splash-slime-sfx/slime_01.ogg 0.5; c splat1 40-cc0-water-splash-slime-sfx/slime_04.ogg 0.5
c fire0 80-CC0-RPG-SFX/spell_fire_02.ogg 2.5; c fire1 80-CC0-RPG-SFX/spell_fire_05.ogg 2.5
c crackle "Micro Pack - Record Fuzzies/Big Crackle.wav" 5.5
c drunk "bb - Slide Whistle (Aug 2021)/Drunk 1.wav" 3.0
c bell $K/impactBell_heavy_002.ogg 1.0
c boing 100-CC0-SFX/spring_02.ogg 0.8
c wipe 40-cc0-water-splash-slime-sfx/bubble_02.ogg 0.7
