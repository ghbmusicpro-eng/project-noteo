import sys, os, json, subprocess, numpy as np, soundfile as sf
from kokoro_onnx import Kokoro
lang=sys.argv[1]; shard=int(sys.argv[2]); nsh=int(sys.argv[3])
V={'en':('af_heart','en-us'),'fr':('ff_siwis','fr-fr'),'es':('ef_dora','es')}[lang]
T={
'en':dict(warm_prompt="Play the scale shown on screen, one octave up. You have three tries.",warm_demo="Here is the scale. Watch the keys, then you will play it.",warm_replay="Your turn: play it back.",warm_wrong="Not quite. Start again from the first note.",warm_done="Scale complete. Now the piece!",prac_finished="Piece mastered!",res_perfect="Great! Clean and in time.",res_passed="Passed.",res_failed="Not there yet.",loop_cleared="Passage cleared!",loop_slower="Let us ease the tempo a little.",loop_faster="Good. Back up a notch.",loop_again="Clean! Once more.",loop_keep="Try again.",intro="Let us look at this piece. First, we warm up with the scale.",focus_prefix="Let us loop bars",focus_one="Let us loop bar",focus_to="to",loop_slow="Let us slow down and get this part right, then back to full speed.",loop_normal="Well done. Back to normal tempo.",slow_catchup="Let us slow it down and get this part right, then back to full speed.",
 rank_rookie="Rookie",rank_apprentice="Apprentice",rank_intermediate="Intermediate",rank_advanced="Advanced",rank_pro="Pro",rank_virtuoso="Virtuoso",rank_maestro="Maestro",rank_up="Rank up! You are now"),
'fr':dict(warm_prompt="Joue la gamme affichée à l’écran, sur une octave. Tu as trois essais.",warm_demo="Voici la gamme. Regarde les touches, puis tu la joueras.",warm_replay="À toi : rejoue-la.",warm_wrong="Pas tout à fait. Reprends depuis la première note.",warm_done="Gamme réussie. Place au morceau !",prac_finished="Morceau maîtrisé !",res_perfect="Super ! Propre et en rythme.",res_passed="Réussi.",res_failed="Pas encore.",loop_cleared="Passage réussi !",loop_slower="On ralentit un peu le tempo.",loop_faster="Bien. On remonte d’un cran.",loop_again="Propre ! Encore une fois.",loop_keep="Réessaie.",intro="Regardons ce morceau. D’abord, on s’échauffe avec la gamme.",focus_prefix="On boucle les mesures",focus_one="On boucle la mesure",focus_to="à",loop_slow="On ralentit pour bien travailler ce passage, puis on revient au tempo normal.",loop_normal="Bien joué. On revient au tempo normal.",slow_catchup="On ralentit pour bien travailler ce passage, puis on revient au tempo normal.",
 rank_rookie="Rookie",rank_apprentice="Apprenti",rank_intermediate="Intermédiaire",rank_advanced="Avancé",rank_pro="Pro",rank_virtuoso="Virtuose",rank_maestro="Maestro",rank_up="Rang supérieur ! Tu es maintenant"),
'es':dict(warm_prompt="Toca la escala que ves en pantalla, una octava hacia arriba. Tienes tres intentos.",warm_demo="Esta es la escala. Mira las teclas y luego la tocarás tú.",warm_replay="Tu turno: tócala.",warm_wrong="Casi. Empieza de nuevo desde la primera nota.",warm_done="Escala completada. ¡Ahora la pieza!",prac_finished="¡Pieza dominada!",res_perfect="¡Genial! Limpio y a tiempo.",res_passed="Superado.",res_failed="Todavía no.",loop_cleared="¡Pasaje superado!",loop_slower="Bajemos un poco el tempo.",loop_faster="Bien. Subimos un escalón.",loop_again="¡Limpio! Una vez más.",loop_keep="Inténtalo otra vez.",intro="Veamos esta pieza. Primero, calentamos con la escala.",focus_prefix="Repetimos los compases",focus_one="Repetimos el compás",focus_to="a",loop_slow="Vamos a tocarlo despacio para dominar este pasaje y luego volvemos al tempo normal.",loop_normal="Bien hecho. Volvemos al tempo normal.",slow_catchup="Vamos a tocarlo despacio para dominar este pasaje y luego volvemos al tempo normal.",
 rank_rookie="Rookie",rank_apprentice="Aprendiz",rank_intermediate="Intermedio",rank_advanced="Avanzado",rank_pro="Pro",rank_virtuoso="Virtuoso",rank_maestro="Maestro",rank_up="¡Subes de rango! Ahora eres")}[lang]
# numbers as words so pronunciation is exact
import re
def numword(n):
    return str(n)
items=dict(T)
for n in range(1,61): items[f'n_{n}']=str(n)
for r in ['rookie','apprentice','intermediate','advanced','pro','virtuoso','maestro']: items[f'rankup_{r}']=T['rank_up']+' '+T['rank_'+r]+('.' if lang!='es' else '.')
for k in [k for k in items if k.startswith('rank_')]: items.pop(k)
k=Kokoro('kokoro.onnx','voices.bin')
out=f'/home/claude/tts/out/{lang}'; os.makedirs(out,exist_ok=True)
for i,(id_,txt) in enumerate(sorted(items.items())):
    if i%nsh!=shard: continue
    p=f'{out}/{id_}.opus'
    if os.path.exists(p): continue
    a,sr=k.create(txt,voice=V[0],speed=1.0,lang=V[1])
    # trim leading/trailing silence
    nz=np.where(np.abs(a)>0.01)[0]
    if len(nz): a=a[max(0,nz[0]-int(0.03*sr)):nz[-1]+int(0.12*sr)]
    sf.write('/tmp/_t%d_%s.wav'%(shard,lang),a,sr)
    subprocess.run(['ffmpeg','-y','-loglevel','error','-i','/tmp/_t%d_%s.wav'%(shard,lang),'-ar','24000','-ac','1','-c:a','libopus','-b:a','32k',p],check=True)
print('done',lang,shard)
