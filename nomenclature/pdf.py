import ezdxf, matplotlib; matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.backends.backend_pdf import PdfPages
from ezdxf.addons.drawing import RenderContext, Frontend
from ezdxf.addons.drawing.matplotlib import MatplotlibBackend
from ezdxf.addons.drawing.config import Configuration, BackgroundPolicy
OUT="/home/user/ROBOT-TEST/nomenclature/"
doc=ezdxf.readfile(OUT+'nomenclature_aciers.dxf')
with PdfPages(OUT+'nomenclature_aciers.pdf') as pdf:
    fig=plt.figure(figsize=(8.27,11.69));ax=fig.add_axes([0.04,0.03,0.92,0.94])
    Frontend(RenderContext(doc),MatplotlibBackend(ax),config=Configuration(background_policy=BackgroundPolicy.WHITE,lineweight_scaling=0.5)).draw_layout(doc.modelspace())
    ax.set_aspect('equal');ax.axis('off');pdf.savefig(fig);plt.close(fig)
    fig=plt.figure(figsize=(8.27,11.69));fig.text(0.07,0.95,"NOTE DE VÉRIFICATION – écarts relevés dans les notes manuscrites",fontsize=12,weight='bold')
    txt="""ERREURS CORRIGÉES DANS LA NOMENCLATURE
1. Hangar lot C : 253,60 ml × 0,888 = 225,20 kg (et non 251,87).
   → 450,39 kg au lieu de 503,75 kg  (−53,36 kg).
2. Hangar N1/N2 : 6 × (0,30 + 8,80) = 54,60 ml (et non 55,20).
   → −0,53 kg par ensemble ×2  (−1,07 kg).
3. S1 – HA8 : cadre corrigé à 2,41 ml (5,71 kg) mais total resté à 10,05 kg
   (ancienne valeur 4,74). 5,71 + 5,31 = 11,02 kg minimum.
4. S1 – épingle 54 : 0,56 ml (+2 cm) incohérent avec S2 (+12 cm) et S3 (0,66).
   Retenu 0,66 ml → HA8 S1 = 11,97 kg/u × 28 = 335,12 kg (au lieu de 281,40).
5. S1 – HA12 : arrondi 107,7 ≈ 108 kg avant ×28 → 3 024 kg.
   Valeur exacte 107,60 × 28 = 3 012,80 kg. Ne jamais arrondir avant multiplication.

POINTS À CONFIRMER (lignes marquées * )
6. S3 – épingles : « 0,66 ml × 0,395 = 0,26 kg » = 1 seule épingle.
   Fût identique à S1 (6 cadres 54×54) → retenu 24 épingles (6,26 kg).
7. S3 – dimension : barres 1,90 et 1,80 ⇒ semelle 2,00 × 1,90.
   Si la semelle fait 2,00 × 1,50, la barre transversale doit être 1,40 (pas 1,80).
8. Hangar lot A (1) : coefficient ×2 appliqué deux fois (ml ×2 puis kg ×2) = ×4.
   Conservé tel quel : valider (2 lits × 2 éléments ?).
9. Hangar N1+N2 : barres ×2 par hangar mais cadres ×1 (133) → incohérent
   si 2 longrines par hangar (manque alors 89,17 kg HA6).
10. Hangar N2 compté comme identique à N1 (le total 1 816,23 l'inclut deux fois).

RÉCAPITULATIF                      Notes        Corrigé       Écart
Semelles HA12                     4 245,23     4 234,08     −11,15
Semelles HA8                        414,21       473,93     +59,72
Hangar HA12                       1 816,23     1 760,72     −55,51
Hangar HA6                          370,74       370,75      +0,01
TOTAL (kg)                        6 846,41     6 839,48      −6,93

Le total global semble juste (−7 kg) mais c'est une compensation
d'erreurs : HA12 surestimé de 67 kg, HA8 sous-estimé de 60 kg.
Commande : prévoir +3 à 5 % de chutes, par diamètre.

Hypothèses : poids HA6 0,222 / HA8 0,395 / HA12 0,888 kg/ml ;
crochets cadres +0,25 m ; épingles +0,12 m (selon vos notes)."""
    fig.text(0.07,0.92,txt,fontsize=8.6,family='DejaVu Sans Mono',va='top')
    pdf.savefig(fig);plt.close(fig)
