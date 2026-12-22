// Predefined Scenarios for TRIAGÔN
// Le Carré d'Or des Positions Canoniques & Études Didactiques
const SCENARIOS = [
    // --- LE PANTHÉON CANONIQUE (DÉCLINAISONS DE LA MATRICE PRINCEPS SANS OMNISWAP) ---
    {
        name: "I. L'Hexathlon Titanesque (Matrice Princeps, 6x3, 6 Oboles)",
        fen: "acbac/cbacba/bacbacb/8/9/8/BACBACB/CBACBA/ACBAC w - ?-? 6! 6",
        desc: "La Matrice Princeps intégrale (6x3, 18 pièces, 6 oboles). Cristallisation parfaite et saturation des 3 rangs, arène centrale libérée."
    },
    {
        name: "II. Le Pentathlon d'Olympie (Nef Amirale, 5x3, 5 Oboles)",
        fen: "a3c/cbacba/bacbacb/8/9/8/BACBACB/CBACBA/A3C w - ?-? 5! 5",
        desc: "Format olympique classique (5x3, 15 pièces, 5 oboles). Rangs 2 et 3 au complet, rang 1 aéré."
    },
    {
        name: "III. La Tétrade d'Athéna (Équilibre & Stratégie, 4x3, 4 Oboles)",
        fen: "a3c/cb2ba/bac1acb/8/9/8/BAC1ACB/CB2BA/A3C w - ?-? 4! 4",
        desc: "Format agile et incisif (4x3, 12 pièces, 4 oboles). Aération axiale et circulation centrale directe."
    },
    {
        name: "IV. Le Trépied d'Apollon (Triathlon Vif, 3x3, 3 Oboles)",
        fen: "5/cb2ba/1acbac1/8/9/8/1ACBAC1/CB2BA/5 w - ?-? 3! 3",
        desc: "Format vif et condensé (3x3, 9 pièces, 3 oboles). Ligne arrière libérée, armée en pointe avancée."
    },
    {
        name: "V. Le Duel d'Arès (Mort Subite, 3x3, 1 Obole)",
        fen: "5/cb2ba/1acbac1/8/9/8/1ACBAC1/CB2BA/5 w - ?-? 3! 1",
        desc: "Duel en mort subite (3x3, 9 pièces, 1 obole). Tension absolue : la moindre perte éteint le Métamorphe !"
    },

    // --- ÉTUDES DIDACTIQUES & DÉFIS TACTIQUES ---
    {
        name: "Défi Tactique : Le Piège de Dolos (Mat en 2)",
        fen: "cacbc/a1ba1a/1bcb(a)cb1/8/1O1O1O1O1/8/1BCB(A)CB1/A1AB1A/CBCAC w - ?-? 5! 1",
        desc: "Étude didactique (Mort Subite, 1 obole). Les Blancs jouent et forcent le Gotcha en 2 coups !"
    },
    {
        name: "Défi Tactique : Le Sautoir Miraculeux (Mat en 2)",
        fen: "5/3c2/7/1c(B)1O4/2O3O2/4C(b(a))3/2c4/A1b1c1/1O3 b d6-e4 ?-? 5! 5",
        desc: "Étude didactique. Les Noirs jouent et forcent le Gotcha en 2 coups via déviation par OmniSwap !"
    },
    {
        name: "Étude d'Anthologie : Le Balancier d'Hermès (Mat en 3)",
        fen: "4c/6/1O5/2O1Oa2/1b(A)c(B)b(A)a(c)O3/2B5/B(A(C))3b2/5a(C)/3C1 b - ?-? 4! 2",
        desc: "Chef-d'œuvre didactique ( 4x3 pièces, 2 oboles, 4 swaps). Les Noirs forcent le Gotcha en 3 coups grâce au déverrouillage de Ko par Zwischenzug et l'effet boomerang !"
    },
    {
        name: "Étude d'Anthologie : Le Chant du Locuste (L'Adieu à l'OmniSwap, Mat en 5)",
        fen: "5/6/5C1/8/4b(A)ab2/3a4/4B2/1A(c)4/5 b - ?-? 3! 3",
        desc: "Chef-d'œuvre didactique sans OmniSwap. Les Noirs forcent le Gotcha en 5 coups : manœuvres coordonnées de piles mixtes (locuste) et monocolores, conclues par une estocade par dépilement à la découverte !"
    }
];

window.SCENARIOS = SCENARIOS;
