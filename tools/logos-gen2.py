A="#ff6b57";B="#20b2aa";INK="#3b2a2a";CR="#fff4e6";Y="#ffc94d"
def note(cx,cy,c="#fff",s=1):
    return f'<ellipse cx="{cx}" cy="{cy}" rx="{14*s}" ry="{10*s}" fill="{c}" transform="rotate(-20 {cx} {cy})"/><rect x="{cx+10*s}" y="{cy-46*s}" width="{5*s}" height="{46*s}" rx="2" fill="{c}"/>'
L=[]
# 1 keys N
L.append(('Touches N',f'<rect width="120" height="120" rx="28" fill="{A}"/><rect x="24" y="24" width="14" height="72" rx="5" fill="#fff"/><rect x="82" y="24" width="14" height="72" rx="5" fill="#fff"/><path d="M31 28 L89 92" stroke="#fff" stroke-width="14" stroke-linecap="round"/><rect x="48" y="24" width="10" height="30" rx="3" fill="{INK}"/><rect x="62" y="66" width="10" height="30" rx="3" fill="{INK}"/>'))
# 2 smiling note
L.append(('Note souriante',f'<circle cx="60" cy="60" r="56" fill="{A}"/>{note(48,78,"#fff",1.2)}<path d="M66 30 q30 4 22 34 q-6 -18 -22 -20z" fill="#fff"/><circle cx="44" cy="76" r="2.5" fill="{A}"/><circle cx="53" cy="74" r="2.5" fill="{A}"/><path d="M44 82 q5 5 10 0" stroke="{A}" stroke-width="2.5" fill="none" stroke-linecap="round"/>'))
# 3 staff badge
L.append(('Portée & étoile',f'<rect width="120" height="120" rx="60" fill="{CR}" stroke="{A}" stroke-width="5"/>'+''.join(f'<line x1="20" x2="100" y1="{44+i*8}" y2="{44+i*8}" stroke="{A}" stroke-width="2.5"/>' for i in range(5))+f'<ellipse cx="46" cy="68" rx="9" ry="6.5" fill="{B}" transform="rotate(-20 46 68)"/><rect x="53" y="36" width="4" height="32" fill="{B}"/><path d="M82 24 l4 9 10 1 -8 6 3 10 -9 -6 -9 6 3 -10 -8 -6 10 -1z" fill="{Y}"/>'))
# 4 sun note
rays=''.join(f'<rect x="57" y="4" width="6" height="16" rx="3" fill="{Y}" transform="rotate({i*45} 60 60)"/>' for i in range(8))
L.append(('Soleil musical',f'{rays}<circle cx="60" cy="60" r="34" fill="{A}"/>{note(54,70,"#fff",.9)}'))
# 5 keyboard
L.append(('Mini clavier',f'<rect width="120" height="120" rx="26" fill="{A}"/><rect x="14" y="30" width="92" height="64" rx="10" fill="#fff"/>'+''.join(f'<line x1="{14+i*23}" x2="{14+i*23}" y1="58" y2="94" stroke="{A}" stroke-opacity=".4" stroke-width="2"/>' for i in (1,2,3))+''.join(f'<rect x="{26+i*23}" y="30" width="14" height="40" rx="3" fill="{INK}"/>' for i in range(3))+f'<circle cx="92" cy="22" r="7" fill="{Y}"/>'))
# 6 bubble
L.append(('Bulle',f'<path d="M14 20 h92 a8 8 0 0 1 8 8 v50 a8 8 0 0 1 -8 8 h-56 l-22 20 v-20 h-14 a8 8 0 0 1 -8 -8 v-50 a8 8 0 0 1 8 -8z" fill="{A}"/>{note(50,66,"#fff",1)}<circle cx="86" cy="42" r="6" fill="{Y}"/><circle cx="86" cy="62" r="6" fill="{B}" opacity=".9"/>'))
# 7 stairs
L.append(('Marches',f'<rect width="120" height="120" rx="28" fill="{CR}" stroke="{A}" stroke-width="4"/>'+''.join(f'<rect x="{18+i*20}" y="{84-i*16}" width="16" height="{20+i*16}" rx="5" fill="{[A,A,A,B,B][i]}"/>' for i in range(5))+f'<circle cx="94" cy="20" r="8" fill="{Y}"/>'))
# 8 wordmark
L.append(('Mot « Noteo »',f'<rect width="120" height="120" rx="28" fill="#fff" stroke="{A}" stroke-width="4"/><text x="60" y="76" text-anchor="middle" font-size="58" font-weight="900" fill="{A}" font-family="system-ui">N</text><ellipse cx="60" cy="94" rx="14" ry="5" fill="{B}"/>'))
def lg(i,n,svg):
    return f'<div class="lg"><svg viewBox="-4 -4 128 128" width="150">{svg}</svg><div class="sm"><svg viewBox="-4 -4 128 128" width="32">{svg}</svg><svg viewBox="-4 -4 128 128" width="20">{svg}</svg></div><b>{i}. {n}</b></div>'
logos=''.join(lg(i+1,n,s) for i,(n,s) in enumerate(L))
# kid page
def phone(inner,bg=CR): return f'<div class="ph" style="background:{bg}">{inner}</div>'
kidhome=phone(f'''<div class="kt"><div class="mas">{ "<svg viewBox='0 0 120 120' width='54'><circle cx='60' cy='60' r='56' fill='"+A+"'/>"+note(48,78,"#fff",1.2)+"<circle cx='44' cy='76' r='2.5' fill='"+A+"'/><circle cx='53' cy='74' r='2.5' fill='"+A+"'/></svg>"}</div><div><b style="font-size:20px">Salut Léo !</b><div style="color:#9b7f73">Prêt à jouer ?</div></div><div class="st">⭐ 12</div></div>
<div class="big" style="background:{A}">▶ Jouer<small>Continue ton morceau</small></div>
<div class="g2"><div style="background:{B}">🎹<br>Mes morceaux</div><div style="background:{Y};color:{INK}">🏆<br>Mes étoiles</div></div>
<div class="path"><i style="background:{A}"></i><i style="background:{A}"></i><i style="background:{B}"></i><i></i><i></i></div><small style="text-align:center;color:#9b7f73">Niveau 2 : Petit pianiste</small>''')
nm=['Do','Ré','Mi','Fa','Sol']; cl=[A,Y,B,'#7a6bff','#ff8fb1']
kn=''.join(f'<div class="kn"><div class="dot" style="background:{cl[i]}"></div><b>{nm[i]}</b></div>' for i in range(5))
kidscore=phone(f'''<div class="kt"><b style="font-size:18px">← Au clair de la lune</b><div class="st" style="background:{B}">🔊</div></div>
<div class="kp"><svg viewBox="0 0 330 110">'''+''.join(f'<line x1="10" x2="320" y1="{30+i*13}" y2="{30+i*13}" stroke="#bbb" stroke-width="2"/>' for i in range(5))+''.join(f'<circle cx="{40+i*62}" cy="{[82,82,82,69,56][i]}" r="15" fill="{cl[[0,0,0,1,2][i]]}"/>' for i in range(5))+f'''</svg></div>
<div class="knr">{kn}</div>
<div class="big" style="background:{B}">🎵 À toi de jouer !</div>''')
kidwin=phone(f'''<div style="text-align:center;margin-top:40px"><div style="font-size:70px">🎉</div><b style="font-size:26px;color:{A}">Bravo !</b><div style="font-size:48px;margin:10px">⭐⭐⭐</div><div style="color:#9b7f73">Tu as réussi les 4 mesures</div></div><div class="big" style="background:{A};margin-top:auto">Suivant ➜</div>''',"#fff9ec")
css=f'''<style>@page{{size:297mm 190mm;margin:0}}*{{box-sizing:border-box}}body{{margin:0;font-family:system-ui,'Segoe UI',sans-serif;color:{INK}}}section{{width:297mm;height:190mm;padding:12mm;background:{CR};page-break-after:always;display:flex;flex-direction:column;gap:6mm}}h1{{margin:0;font-size:26px;color:{A}}}p{{margin:0;color:#9b7f73}}
.lgs{{display:grid;grid-template-columns:repeat(4,1fr);gap:14px;flex:1}}.lg{{background:#fff;border-radius:18px;padding:12px;display:flex;flex-direction:column;align-items:center;gap:8px;justify-content:center}}.sm{{display:flex;gap:8px;align-items:center}}
.row{{display:flex;gap:10mm;justify-content:center;align-items:center;flex:1}}.ph{{width:300px;height:470px;border:2px solid #e8d5c0;border-radius:28px;padding:14px;display:flex;flex-direction:column;gap:12px;overflow:hidden}}
.kt{{display:flex;align-items:center;gap:10px;justify-content:space-between}}.st{{background:{Y};border-radius:20px;padding:8px 12px;font-weight:700}}.big{{border-radius:24px;padding:20px;color:#fff;font-size:24px;font-weight:800;text-align:center}}.big small{{display:block;font-size:12px;font-weight:500;opacity:.9}}
.g2{{display:grid;grid-template-columns:1fr 1fr;gap:10px}}.g2 div{{border-radius:22px;padding:18px 8px;text-align:center;color:#fff;font-weight:700;font-size:16px}}.path{{display:flex;gap:8px}}.path i{{flex:1;height:14px;border-radius:7px;background:#eadccc}}
.kp{{background:#fff;border-radius:20px;padding:8px}}.knr{{display:flex;justify-content:space-between}}.kn{{display:flex;flex-direction:column;align-items:center;gap:4px}}.dot{{width:34px;height:34px;border-radius:50%}}</style>'''
html=f'<html><meta charset=utf-8>{css}<body><section><h1>Logos pour Noteo · Corail</h1><p>Dis-moi les numéros que tu aimes (affichés aussi en petit, comme une icône d\'app).</p><div class="lgs">{logos}</div></section><section><h1>Mode enfant · aperçu en corail</h1><p>Gros boutons, peu de texte, notes en couleurs avec leur nom (Do Ré Mi), étoiles et récompenses, un seul chemin à suivre.</p><div class="row">{kidhome}{kidscore}{kidwin}</div></section></body></html>'
open('d2.html','w').write(html)
