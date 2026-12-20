import 'server-only' // keeps this file out of the browser - do not remove this line
import type { Challenge } from '@/lib/types'

/**
 * ============================================================================
 *  BIOTECH CTF - ALL CHALLENGE CONTENT LIVES IN THIS ONE FILE
 * ============================================================================
 *  Edit the text, answers, points and hints below, save, and redeploy.
 *  Read CONTENT_GUIDE.md first - it explains every field with examples.
 *
 *  Every challenge comes in 5 VERSIONS. The first (the story/data/answers/hints written directly in the challenge)
 *  is version 1; `variants` holds versions 2 to 5. A team is given exactly one version of each challenge, fixed for the
 *  whole event, and the versions rotate from team to team (rule: lib/variants.ts, key for the organizer: npm run variants).
 *  Title, points, difficulty and order are shared. The versions have different numbers and sequences and different answers,
 *  so copying a neighbour's answer does not work.
 *
 *  Quick rules
 *   - Keep the commas, quotes and brackets exactly as they are.
 *   - Text goes between double quotes "like this". To type a double quote
 *     inside text, write \"  (backslash first).
 *   - `story` and `data` can be one string, or a list of lines. A version without `story` reuses version 1's story.
 *   - Every version needs exactly THREE hints. Hint 3 reveals that version's answer.
 *   - `answers` = the correct answer first, then every spelling you also accept.
 *     Flags are written FLAG{...}; the bare value (and BIO{...}) is accepted too.
 *   - After editing run:  npm run check:content   (and  npm test ) - the tests re-solve every version from its own text.
 *
 *  Answers and hints never reach the browser until a team has earned them.
 * ============================================================================
 */

/** The standard genetic code, as printed in question 3. */
const CODON_TABLE = [
  "1st |                2nd base                | 3rd",
  "    |  U         C         A         G       |",
  "----+----------------------------------------+----",
  " U  | UUU F     UCU S     UAU Y     UGU C    |  U",
  "    | UUC F     UCC S     UAC Y     UGC C    |  C",
  "    | UUA L     UCA S     UAA STOP  UGA STOP |  A",
  "    | UUG L     UCG S     UAG STOP  UGG W    |  G",
  "----+----------------------------------------+----",
  " C  | CUU L     CCU P     CAU H     CGU R    |  U",
  "    | CUC L     CCC P     CAC H     CGC R    |  C",
  "    | CUA L     CCA P     CAA Q     CGA R    |  A",
  "    | CUG L     CCG P     CAG Q     CGG R    |  G",
  "----+----------------------------------------+----",
  " A  | AUU I     ACU T     AAU N     AGU S    |  U",
  "    | AUC I     ACC T     AAC N     AGC S    |  C",
  "    | AUA I     ACA T     AAA K     AGA R    |  A",
  "    | AUG M     ACG T     AAG K     AGG R    |  G",
  "----+----------------------------------------+----",
  " G  | GUU V     GCU A     GAU D     GGU G    |  U",
  "    | GUC V     GCC A     GAC D     GGC G    |  C",
  "    | GUA V     GCA A     GAA E     GGA G    |  A",
  "    | GUG V     GCG A     GAG E     GGG G    |  G",
  "----+----------------------------------------+----",
]

/** The simplified inheritance guide and ten-disease database used in question 8. */
const INHERITANCE_GUIDE = [
  "AD  AUTOSOMAL DOMINANT: one altered copy can cause the condition. An affected heterozygous parent and an unaffected parent give each child a 50% chance.",
  "AR  AUTOSOMAL RECESSIVE: two altered copies are needed. Two carrier parents give each child a 25% chance of being affected.",
  "XLR X-LINKED RECESSIVE: the gene is on the X chromosome. A carrier mother and unaffected father give each son a 50% chance of being affected; daughters are not affected in this cross.",
  "MITO MITOCHONDRIAL: mitochondrial variants are passed through the mother. An affected father does not pass the variant to children.",
  "Pedigree symbols: square = male; circle = female; filled = affected; half-filled = unaffected carrier; empty = tested unaffected; diamond = child whose sex is not yet known.",
]
const DISEASE_DATABASE = [
  "01  Cystic fibrosis [AR] — CFTR; thick mucus and recurrent lung infections",
  "02  Sickle cell disease [AR] — HBB; sickle-shaped red cells and painful crises",
  "03  Tay-Sachs disease [AR] — HEXA; progressive neurological deterioration",
  "04  Phenylketonuria [AR] — PAH; elevated phenylalanine if untreated",
  "05  Duchenne muscular dystrophy [XLR] — DMD; progressive childhood muscle weakness",
  "06  Hemophilia A [XLR] — F8; reduced clotting factor VIII and prolonged bleeding",
  "07  G6PD deficiency [XLR] — G6PD; red-cell breakdown after oxidative stress, including some foods or medicines",
  "08  Huntington disease [AD] — HTT; adult-onset movement and cognitive changes",
  "09  Neurofibromatosis type 1 [AD] — NF1; café-au-lait spots and neurofibromas",
  "10  Leber hereditary optic neuropathy [MITO] — mtDNA; central vision loss",
]

export const challenges: Challenge[] = [
  // ---------------------------------------------------------------- 1
{
  "id": "dna-transcription",
  "order": 1,
  "title": "The DNA Transcription File",
  "domain": "Molecular Biology",
  "difficulty": "Easy",
  "points": 100,
  "story": [
    "The sequence below is a **DNA template strand**. Find the **mRNA transcript** that corresponds to it.",
    "",
    "**Flag format:** `FLAG{SEQUENCE}` - letters only, no spaces."
  ],
  "data": [
    "3'-TACGGCTAACGTCA-5'"
  ],
  "answers": [
    "FLAG{AUGCCGAUUGCAGU}",
    "AUGCCGAUUGCAGU"
  ],
  "hints": [
    "Match each nucleotide in the template with the RNA nucleotide that pairs with it.",
    "The template is written 3′→5′, so the matching mRNA can be read from left to right as 5′→3′. Remember that RNA uses U rather than T.",
    "The mRNA sequence is `AUGCCGAUUGCAGU`. Submit `FLAG{AUGCCGAUUGCAGU}`."
  ],
  "match": "sequence",
  "maxWrongAttempts": 3,
  "variants": [
    {
      "data": [
        "3'-ACGTGGAGAGGA-5'"
      ],
      "answers": [
        "FLAG{UGCACCUCUCCU}",
        "UGCACCUCUCCU"
      ],
      "hints": [
        "Match each nucleotide in the template with the RNA nucleotide that pairs with it.",
        "The template is written 3′→5′, so the matching mRNA can be read from left to right as 5′→3′. Remember that RNA uses U rather than T.",
        "The mRNA sequence is `UGCACCUCUCCU`. Submit `FLAG{UGCACCUCUCCU}`."
      ]
    },
    {
      "data": [
        "3'-ATGGCGGTAACTCTC-5'"
      ],
      "answers": [
        "FLAG{UACCGCCAUUGAGAG}",
        "UACCGCCAUUGAGAG"
      ],
      "hints": [
        "Match each nucleotide in the template with the RNA nucleotide that pairs with it.",
        "The template is written 3′→5′, so the matching mRNA can be read from left to right as 5′→3′. Remember that RNA uses U rather than T.",
        "The mRNA sequence is `UACCGCCAUUGAGAG`. Submit `FLAG{UACCGCCAUUGAGAG}`."
      ]
    },
    {
      "data": [
        "3'-TGTCGACGTCCTT-5'"
      ],
      "answers": [
        "FLAG{ACAGCUGCAGGAA}",
        "ACAGCUGCAGGAA"
      ],
      "hints": [
        "Match each nucleotide in the template with the RNA nucleotide that pairs with it.",
        "The template is written 3′→5′, so the matching mRNA can be read from left to right as 5′→3′. Remember that RNA uses U rather than T.",
        "The mRNA sequence is `ACAGCUGCAGGAA`. Submit `FLAG{ACAGCUGCAGGAA}`."
      ]
    },
    {
      "data": [
        "3'-ATCCATGACATGTG-5'"
      ],
      "answers": [
        "FLAG{UAGGUACUGUACAC}",
        "UAGGUACUGUACAC"
      ],
      "hints": [
        "Match each nucleotide in the template with the RNA nucleotide that pairs with it.",
        "The template is written 3′→5′, so the matching mRNA can be read from left to right as 5′→3′. Remember that RNA uses U rather than T.",
        "The mRNA sequence is `UAGGUACUGUACAC`. Submit `FLAG{UAGGUACUGUACAC}`."
      ]
    }
  ]
},
  // ---------------------------------------------------------------- 2
{
  "id": "ecori-sites",
  "order": 2,
  "title": "The Restriction Enzyme Investigation",
  "domain": "Genetic Engineering",
  "difficulty": "Easy",
  "points": 100,
  "story": [
    "A researcher wants to digest an unknown **linear** DNA molecule with the restriction enzyme **EcoRI**.",
    "",
    "- Recognition sequence: `5'-GAATTC-3'`",
    "- EcoRI cuts between the G and the first A: `G^AATTC`",
    "",
    "The whole molecule is given below as one continuous 5' → 3' strand. Find **every exact occurrence** of the recognition sequence - each one is one cut. Look-alike sequences that are not exactly `GAATTC` do not count, and a site is counted once even though it reads the same on both strands.",
    "",
    "**Your mission:** count the total number of EcoRI cuts. (Count cuts, **not** fragments.)",
    "",
    "**Flag format:** `FLAG{NUMBER_OF_CUTS}` - write the number in place of NUMBER_OF_CUTS."
  ],
  "data": [
    "AGAGACGAATTTCGCAGAATTCACGGAGTTCTAAGGGAATTCGGCATTCCGAATTGCACGGATCCCGCCGGAATTCGCGAGAATTCGAAGGAAATTCTAACCGAATTCAGAATTCAAGAATTCACATGAATCCCAAATTCGGTC"
  ],
  "answers": [
    "FLAG{7}",
    "7"
  ],
  "hints": [
    "Because the recognition site is six bases long, scan the sequence with overlapping six-nucleotide windows. Do not skip ahead after a near-match.",
    "Use a pencil-style scan: mark the first base of each exact match, then continue from the next nucleotide. A single changed base makes that window a non-match.",
    "The exact sites begin at positions 17, 37, 71, 81, 103, 110, 118. There are 7 cuts. Submit `FLAG{7}`."
  ],
  "match": "text",
  "maxWrongAttempts": 3,
  "variants": [
    {
      "data": [
        "GGAGAATTCGCTTGGAATTCGTTTGGAATTCTAGGAATTGGAAGGGAATTAGGCATTCTGCGGAATTCCTCGAAATTCGGGACAATTCTATGAATCCTTCGTATTCTTCTGAGTTCGGAATTCTCA"
      ],
      "answers": [
        "FLAG{5}",
        "5"
      ],
      "hints": [
        "Because the recognition site is six bases long, scan the sequence with overlapping six-nucleotide windows. Do not skip ahead after a near-match.",
        "Use a pencil-style scan: mark the first base of each exact match, then continue from the next nucleotide. A single changed base makes that window a non-match.",
        "The exact sites begin at positions 4, 15, 26, 63, 118. There are 5 cuts. Submit `FLAG{5}`."
      ]
    },
    {
      "data": [
        "ATCAATTCTCGTGAATTCCGTCTGAATTCCAGAATGCAGAATTCCCGAATTTTATGAATTCTAGAATTCGGAGTAAATTCTGTATTCCGAATTCTTGGATCCTTGGAGTTCTCGAACTCT"
      ],
      "answers": [
        "FLAG{6}",
        "6"
      ],
      "hints": [
        "Because the recognition site is six bases long, scan the sequence with overlapping six-nucleotide windows. Do not skip ahead after a near-match.",
        "Use a pencil-style scan: mark the first base of each exact match, then continue from the next nucleotide. A single changed base makes that window a non-match.",
        "The exact sites begin at positions 13, 24, 39, 56, 64, 89. There are 6 cuts. Submit `FLAG{6}`."
      ]
    },
    {
      "data": [
        "GTAGCTGAACTCCGGATCCTTGAATTCTGAAGAATTCGTTAGAATTCATGCGGAATTCTTGCCGAATTCCTCTGGAATTGTGTGGGAATTTGGAATGCTCTCGAATTATTCGGAATTCAGAATTCACGAATTCTAGCGAAATTCAAG"
      ],
      "answers": [
        "FLAG{8}",
        "8"
      ],
      "hints": [
        "Because the recognition site is six bases long, scan the sequence with overlapping six-nucleotide windows. Do not skip ahead after a near-match.",
        "Use a pencil-style scan: mark the first base of each exact match, then continue from the next nucleotide. A single changed base makes that window a non-match.",
        "The exact sites begin at positions 22, 32, 42, 53, 64, 113, 120, 128. There are 8 cuts. Submit `FLAG{8}`."
      ]
    },
    {
      "data": [
        "CGATCTGAATTCTATTTTAATTCTGTGAGAATTCGGAATTCCTTTTGAATTCTGCTGAATTCCCTAAGAATTCACGGGAATTCATCAGTATTCCGAATTCTGAATCCAATCGAGTTCAGTTGAATGCGGAATTCCATCT"
      ],
      "answers": [
        "FLAG{9}",
        "9"
      ],
      "hints": [
        "Because the recognition site is six bases long, scan the sequence with overlapping six-nucleotide windows. Do not skip ahead after a near-match.",
        "Use a pencil-style scan: mark the first base of each exact match, then continue from the next nucleotide. A single changed base makes that window a non-match.",
        "The exact sites begin at positions 7, 29, 36, 47, 57, 68, 78, 95, 129. There are 9 cuts. Submit `FLAG{9}`."
      ]
    }
  ]
},

  // ---------------------------------------------------------------- 3
{
  "id": "protein-message",
  "order": 3,
  "title": "The Hidden Protein Message",
  "domain": "Protein Biology",
  "difficulty": "Easy",
  "points": 150,
  "story": [
    "A DNA coding sequence is shown below. Decode it using the reference table: each three-base codon corresponds to an amino acid represented by one letter.",
    "",
    "Write the one-letter codes in sequence order and submit the result as your flag.",
    "",
    "**Flag format:** `FLAG{AMINO_ACID_LETTERS}`."
  ],
  "data": [
    "CODING STRAND (5'→3')",
    "5'-CCAGAACCTACTATCGATGAAAGT-3'"
  ],
  "answers": [
    "FLAG{PEPTIDES}",
    "PEPTIDES"
  ],
  "hints": [
    "The reference table uses RNA codons. Convert the coding DNA to mRNA by replacing T with U.",
    "Open the codon reference. Look up each triplet and record the amino acid’s one-letter code, keeping the same order.",
    "The translated one-letter sequence is `PEPTIDES`. Submit `FLAG{PEPTIDES}`."
  ],
  "match": "text",
  "maxWrongAttempts": 3,
  "variants": [
    {
      "data": [
        "CODING STRAND (5'→3')",
        "5'-GCGAATACGATCGGTGAGAATTCA-3'"
      ],
      "answers": [
        "FLAG{ANTIGENS}",
        "ANTIGENS"
      ],
      "hints": [
        "The reference table uses RNA codons. Convert the coding DNA to mRNA by replacing T with U.",
        "Open the codon reference. Look up each triplet and record the amino acid’s one-letter code, keeping the same order.",
        "The translated one-letter sequence is `ANTIGENS`. Submit `FLAG{ANTIGENS}`."
      ]
    },
    {
      "data": [
        "CODING STRAND (5'→3')",
        "5'-GCCTTGCTAGAGCTCGAGTCT-3'"
      ],
      "answers": [
        "FLAG{ALLELES}",
        "ALLELES"
      ],
      "hints": [
        "The reference table uses RNA codons. Convert the coding DNA to mRNA by replacing T with U.",
        "Open the codon reference. Look up each triplet and record the amino acid’s one-letter code, keeping the same order.",
        "The translated one-letter sequence is `ALLELES`. Submit `FLAG{ALLELES}`."
      ]
    },
    {
      "data": [
        "CODING STRAND (5'→3')",
        "5'-TGCGCGACTGCTTTATACTCAACG-3'"
      ],
      "answers": [
        "FLAG{CATALYST}",
        "CATALYST"
      ],
      "hints": [
        "The reference table uses RNA codons. Convert the coding DNA to mRNA by replacing T with U.",
        "Open the codon reference. Look up each triplet and record the amino acid’s one-letter code, keeping the same order.",
        "The translated one-letter sequence is `CATALYST`. Submit `FLAG{CATALYST}`."
      ]
    },
    {
      "data": [
        "CODING STRAND (5'→3')",
        "5'-CCGGCGACCCACTGGGCATATTCA-3'"
      ],
      "answers": [
        "FLAG{PATHWAYS}",
        "PATHWAYS"
      ],
      "hints": [
        "The reference table uses RNA codons. Convert the coding DNA to mRNA by replacing T with U.",
        "Open the codon reference. Look up each triplet and record the amino acid’s one-letter code, keeping the same order.",
        "The translated one-letter sequence is `PATHWAYS`. Submit `FLAG{PATHWAYS}`."
      ]
    }
  ],
  "referenceTitle": "Standard genetic code",
  "referenceContent": "GENETIC CODE - mRNA codons and their one-letter amino acids\n1st |                2nd base                | 3rd\n    |  U         C         A         G       |\n----+----------------------------------------+----\n U  | UUU F     UCU S     UAU Y     UGU C    |  U\n    | UUC F     UCC S     UAC Y     UGC C    |  C\n    | UUA L     UCA S     UAA STOP  UGA STOP |  A\n    | UUG L     UCG S     UAG STOP  UGG W    |  G\n----+----------------------------------------+----\n C  | CUU L     CCU P     CAU H     CGU R    |  U\n    | CUC L     CCC P     CAC H     CGC R    |  C\n    | CUA L     CCA P     CAA Q     CGA R    |  A\n    | CUG L     CCG P     CAG Q     CGG R    |  G\n----+----------------------------------------+----\n A  | AUU I     ACU T     AAU N     AGU S    |  U\n    | AUC I     ACC T     AAC N     AGC S    |  C\n    | AUA I     ACA T     AAA K     AGA R    |  A\n    | AUG M     ACG T     AAG K     AGG R    |  G\n----+----------------------------------------+----\n G  | GUU V     GCU A     GAU D     GGU G    |  U\n    | GUC V     GCC A     GAC D     GGC G    |  C\n    | GUA V     GCA A     GAA E     GGA G    |  A\n    | GUG V     GCG A     GAG E     GGG G    |  G\n----+----------------------------------------+----"
},

  // ---------------------------------------------------------------- 4
{
  "id": "gene-switch",
  "order": 4,
  "title": "The Gene Switch",
  "domain": "Synthetic Biology",
  "difficulty": "Easy",
  "points": 150,
  "story": [
    "A researcher has built a simplified biological **gene switch**. The gene is either **OFF = 0** or **ON = 1**, and it **remembers** its previous state:",
    "",
    "- At the start, the gene is **OFF**.",
    "- When the input **reaches or exceeds the upper threshold**, the gene switches **ON**.",
    "- When the input **falls to or below the lower threshold**, the gene switches **OFF**.",
    "- When the input lies **between** the two thresholds, the gene **keeps its previous state**.",
    "",
    "Apply the inputs one after another, in the order given.",
    "",
    "**Your mission:** write the gene's state **after every input** as one continuous binary sequence (one digit per input).",
    "",
    "**Flag format:** `FLAG{BINARY_SEQUENCE}` - digits only, no spaces."
  ],
  "data": [
    "UPPER THRESHOLD (switch ON at or above) : 65",
    "LOWER THRESHOLD (switch OFF at or below): 40",
    "STARTING STATE                          : OFF (0)",
    "",
    "INPUT  1    2    3    4    5    6    7    8    9    10",
    "VALUE  40   37   64   70   23   65   63   43   23   66"
  ],
  "answers": [
    "FLAG{0001011101}",
    "0001011101"
  ],
  "hints": [
    "Sort each input mentally into three groups: at/above the upper threshold, at/below the lower threshold, or between the two.",
    "Begin at OFF. Only the first two groups force a change; for an input between the thresholds, carry forward the last state.",
    "The state after each input is `0001011101`. Submit `FLAG{0001011101}`."
  ],
  "match": "text",
  "maxWrongAttempts": 3,
  "variants": [
    {
      "data": [
        "UPPER THRESHOLD (switch ON at or above) : 60",
        "LOWER THRESHOLD (switch OFF at or below): 25",
        "STARTING STATE                          : OFF (0)",
        "",
        "INPUT  1    2    3    4    5    6    7    8",
        "VALUE  33   71   25   38   31   17   60   54"
      ],
      "answers": [
        "FLAG{01000011}",
        "01000011"
      ],
      "hints": [
        "Sort each input mentally into three groups: at/above the upper threshold, at/below the lower threshold, or between the two.",
        "Begin at OFF. Only the first two groups force a change; for an input between the thresholds, carry forward the last state.",
        "The state after each input is `01000011`. Submit `FLAG{01000011}`."
      ]
    },
    {
      "data": [
        "UPPER THRESHOLD (switch ON at or above) : 65",
        "LOWER THRESHOLD (switch OFF at or below): 25",
        "STARTING STATE                          : OFF (0)",
        "",
        "INPUT  1    2    3    4    5    6    7    8    9",
        "VALUE  8    59   60   87   37   66   25   65   9"
      ],
      "answers": [
        "FLAG{000111010}",
        "000111010"
      ],
      "hints": [
        "Sort each input mentally into three groups: at/above the upper threshold, at/below the lower threshold, or between the two.",
        "Begin at OFF. Only the first two groups force a change; for an input between the thresholds, carry forward the last state.",
        "The state after each input is `000111010`. Submit `FLAG{000111010}`."
      ]
    },
    {
      "data": [
        "UPPER THRESHOLD (switch ON at or above) : 65",
        "LOWER THRESHOLD (switch OFF at or below): 40",
        "STARTING STATE                          : OFF (0)",
        "",
        "INPUT  1    2    3    4    5    6    7    8    9    10",
        "VALUE  46   58   21   68   11   57   65   60   40   18"
      ],
      "answers": [
        "FLAG{0001001100}",
        "0001001100"
      ],
      "hints": [
        "Sort each input mentally into three groups: at/above the upper threshold, at/below the lower threshold, or between the two.",
        "Begin at OFF. Only the first two groups force a change; for an input between the thresholds, carry forward the last state.",
        "The state after each input is `0001001100`. Submit `FLAG{0001001100}`."
      ]
    },
    {
      "data": [
        "UPPER THRESHOLD (switch ON at or above) : 80",
        "LOWER THRESHOLD (switch OFF at or below): 30",
        "STARTING STATE                          : OFF (0)",
        "",
        "INPUT  1    2    3    4    5    6    7    8    9",
        "VALUE  72   83   80   66   37   30   90   53   89"
      ],
      "answers": [
        "FLAG{011110111}",
        "011110111"
      ],
      "hints": [
        "Sort each input mentally into three groups: at/above the upper threshold, at/below the lower threshold, or between the two.",
        "Begin at OFF. Only the first two groups force a change; for an input between the thresholds, carry forward the last state.",
        "The state after each input is `011110111`. Submit `FLAG{011110111}`."
      ]
    }
  ]
},

  // ---------------------------------------------------------------- 5
{
  "id": "cafeteria",
  "order": 5,
  "title": "The Contaminated Cafeteria",
  "domain": "Epidemiology",
  "difficulty": "Medium",
  "points": 250,
  "story": [
    "After a shared workshop lunch, **12 attendees** were followed up; **six became ill**. Five dishes may be linked to the outbreak.",
    "",
    "Use the patient records to identify the dish with the greatest relative risk (RR). Compare the people who ate each dish with those who did not.",
    "",
    "**Attack rate** = (ill people in a group ÷ total people in that group) × 100.",
    "**Relative risk** = exposed attack rate ÷ unexposed attack rate.",
    "",
    "**Flag format:** `FLAG{DISH_RR}` - round RR to one decimal place."
  ],
  "data": [
    "PATIENT RECORDS  (Yes = ate dish / became ill)",
    "",
    "ID   NACHOS     TEA        BURGER     RICE       CAKE     ILL",
    "-------------------------------------------------------------",
    "P01  Yes        No         Yes        Yes        No       Yes",
    "P02  Yes        No         Yes        Yes        Yes      Yes",
    "P03  Yes        Yes        No         No         No       Yes",
    "P04  No         No         Yes        Yes        Yes      Yes",
    "P05  No         No         Yes        No         Yes      Yes",
    "P06  No         Yes        Yes        Yes        No       Yes",
    "P07  No         Yes        No         No         No       No",
    "P08  No         Yes        Yes        Yes        Yes      No",
    "P09  No         Yes        Yes        Yes        No       No",
    "P10  No         Yes        Yes        Yes        Yes      No",
    "P11  No         No         Yes        Yes        No       No",
    "P12  No         No         No         No         No       No"
  ],
  "answers": [
    "FLAG{NACHOS_3.0}",
    "NACHOS_3.0",
    "NACHOS 3.0"
  ],
  "hints": [
    "For one dish, split the patient list into two groups: those who ate it and those who did not. Count the ill patients in each group.",
    "Calculate an attack rate separately for both groups, then divide the exposed rate by the unexposed rate. Repeat for all five dishes.",
    "The highest relative risk is for **NACHOS**: 100.0% exposed attack rate ÷ 33.3% unexposed attack rate = 3.0. Submit `FLAG{NACHOS_3.0}`. Other dish RRs: BURGER 1.7, CAKE 1.4, RICE 1.0, TEA 0.5."
  ],
  "match": "text",
  "maxWrongAttempts": 3,
  "variants": [
    {
      "story": [
        "After a shared workshop lunch, **12 attendees** were followed up; **six became ill**. Five dishes may be linked to the outbreak.",
        "",
        "Use the patient records to identify the dish with the greatest relative risk (RR). Compare the people who ate each dish with those who did not.",
        "",
        "**Attack rate** = (ill people in a group ÷ total people in that group) × 100.",
        "**Relative risk** = exposed attack rate ÷ unexposed attack rate.",
        "",
        "**Flag format:** `FLAG{DISH_RR}` - round RR to one decimal place."
      ],
      "data": [
        "PATIENT RECORDS  (Yes = ate dish / became ill)",
        "",
        "ID   DUMPLINGS  JUICE      WRAP       NOODLES    FRUIT    ILL",
        "-------------------------------------------------------------",
        "P01  No         Yes        Yes        Yes        No       Yes",
        "P02  Yes        Yes        No         No         No       Yes",
        "P03  No         Yes        Yes        Yes        No       No",
        "P04  Yes        No         Yes        Yes        No       Yes",
        "P05  No         No         Yes        Yes        No       No",
        "P06  No         No         Yes        No         Yes      Yes",
        "P07  Yes        No         Yes        Yes        Yes      Yes",
        "P08  No         Yes        Yes        Yes        Yes      No",
        "P09  No         No         Yes        Yes        Yes      Yes",
        "P10  No         No         No         No         No       No",
        "P11  No         Yes        No         No         No       No",
        "P12  No         Yes        Yes        Yes        Yes      No"
      ],
      "answers": [
        "FLAG{DUMPLINGS_3.0}",
        "DUMPLINGS_3.0",
        "DUMPLINGS 3.0"
      ],
      "hints": [
        "For one dish, split the patient list into two groups: those who ate it and those who did not. Count the ill patients in each group.",
        "Calculate an attack rate separately for both groups, then divide the exposed rate by the unexposed rate. Repeat for all five dishes.",
        "The highest relative risk is for **DUMPLINGS**: 100.0% exposed attack rate ÷ 33.3% unexposed attack rate = 3.0. Submit `FLAG{DUMPLINGS_3.0}`. Other dish RRs: WRAP 1.7, FRUIT 1.4, NOODLES 1.0, JUICE 0.5."
      ]
    },
    {
      "story": [
        "After a shared workshop lunch, **12 attendees** were followed up; **six became ill**. Five dishes may be linked to the outbreak.",
        "",
        "Use the patient records to identify the dish with the greatest relative risk (RR). Compare the people who ate each dish with those who did not.",
        "",
        "**Attack rate** = (ill people in a group ÷ total people in that group) × 100.",
        "**Relative risk** = exposed attack rate ÷ unexposed attack rate.",
        "",
        "**Flag format:** `FLAG{DISH_RR}` - round RR to one decimal place."
      ],
      "data": [
        "PATIENT RECORDS  (Yes = ate dish / became ill)",
        "",
        "ID   SANDWICH   SOUP       PASTA      SALAD      PUDDING  ILL",
        "-------------------------------------------------------------",
        "P01  No         Yes        Yes        Yes        Yes      No",
        "P02  Yes        No         Yes        Yes        Yes      Yes",
        "P03  No         Yes        No         No         No       No",
        "P04  No         No         Yes        Yes        Yes      Yes",
        "P05  No         No         No         No         No       No",
        "P06  Yes        No         Yes        Yes        No       Yes",
        "P07  No         Yes        Yes        Yes        No       No",
        "P08  No         No         Yes        No         Yes      Yes",
        "P09  No         No         Yes        Yes        No       No",
        "P10  Yes        Yes        No         No         No       Yes",
        "P11  No         Yes        Yes        Yes        Yes      No",
        "P12  No         Yes        Yes        Yes        No       Yes"
      ],
      "answers": [
        "FLAG{SANDWICH_3.0}",
        "SANDWICH_3.0",
        "SANDWICH 3.0"
      ],
      "hints": [
        "For one dish, split the patient list into two groups: those who ate it and those who did not. Count the ill patients in each group.",
        "Calculate an attack rate separately for both groups, then divide the exposed rate by the unexposed rate. Repeat for all five dishes.",
        "The highest relative risk is for **SANDWICH**: 100.0% exposed attack rate ÷ 33.3% unexposed attack rate = 3.0. Submit `FLAG{SANDWICH_3.0}`. Other dish RRs: PASTA 1.7, PUDDING 1.4, SALAD 1.0, SOUP 0.5."
      ]
    },
    {
      "story": [
        "After a shared workshop lunch, **12 attendees** were followed up; **six became ill**. Five dishes may be linked to the outbreak.",
        "",
        "Use the patient records to identify the dish with the greatest relative risk (RR). Compare the people who ate each dish with those who did not.",
        "",
        "**Attack rate** = (ill people in a group ÷ total people in that group) × 100.",
        "**Relative risk** = exposed attack rate ÷ unexposed attack rate.",
        "",
        "**Flag format:** `FLAG{DISH_RR}` - round RR to one decimal place."
      ],
      "data": [
        "PATIENT RECORDS  (Yes = ate dish / became ill)",
        "",
        "ID   TACOS      LASSI      BIRYANI    PARATHA    KHEER    ILL",
        "-------------------------------------------------------------",
        "P01  No         No         Yes        No         Yes      Yes",
        "P02  No         No         Yes        Yes        No       No",
        "P03  Yes        Yes        No         No         No       Yes",
        "P04  No         Yes        Yes        Yes        Yes      No",
        "P05  Yes        No         Yes        Yes        No       Yes",
        "P06  No         Yes        Yes        Yes        Yes      No",
        "P07  No         Yes        Yes        Yes        No       Yes",
        "P08  No         No         No         No         No       No",
        "P09  Yes        No         Yes        Yes        Yes      Yes",
        "P10  No         Yes        No         No         No       No",
        "P11  No         No         Yes        Yes        Yes      Yes",
        "P12  No         Yes        Yes        Yes        No       No"
      ],
      "answers": [
        "FLAG{TACOS_3.0}",
        "TACOS_3.0",
        "TACOS 3.0"
      ],
      "hints": [
        "For one dish, split the patient list into two groups: those who ate it and those who did not. Count the ill patients in each group.",
        "Calculate an attack rate separately for both groups, then divide the exposed rate by the unexposed rate. Repeat for all five dishes.",
        "The highest relative risk is for **TACOS**: 100.0% exposed attack rate ÷ 33.3% unexposed attack rate = 3.0. Submit `FLAG{TACOS_3.0}`. Other dish RRs: BIRYANI 1.7, KHEER 1.4, PARATHA 1.0, LASSI 0.5."
      ]
    },
    {
      "story": [
        "After a shared workshop lunch, **12 attendees** were followed up; **six became ill**. Five dishes may be linked to the outbreak.",
        "",
        "Use the patient records to identify the dish with the greatest relative risk (RR). Compare the people who ate each dish with those who did not.",
        "",
        "**Attack rate** = (ill people in a group ÷ total people in that group) × 100.",
        "**Relative risk** = exposed attack rate ÷ unexposed attack rate.",
        "",
        "**Flag format:** `FLAG{DISH_RR}` - round RR to one decimal place."
      ],
      "data": [
        "PATIENT RECORDS  (Yes = ate dish / became ill)",
        "",
        "ID   MOMO       COFFEE     IDLI       DOSA       HALWA    ILL",
        "-------------------------------------------------------------",
        "P01  No         Yes        Yes        Yes        Yes      No",
        "P02  No         No         Yes        Yes        Yes      Yes",
        "P03  Yes        No         Yes        Yes        No       Yes",
        "P04  No         Yes        Yes        Yes        No       No",
        "P05  No         Yes        Yes        Yes        No       Yes",
        "P06  No         No         Yes        Yes        No       No",
        "P07  Yes        Yes        No         No         No       Yes",
        "P08  No         Yes        Yes        Yes        Yes      No",
        "P09  No         No         Yes        No         Yes      Yes",
        "P10  Yes        No         Yes        Yes        Yes      Yes",
        "P11  No         No         No         No         No       No",
        "P12  No         Yes        No         No         No       No"
      ],
      "answers": [
        "FLAG{MOMO_3.0}",
        "MOMO_3.0",
        "MOMO 3.0"
      ],
      "hints": [
        "For one dish, split the patient list into two groups: those who ate it and those who did not. Count the ill patients in each group.",
        "Calculate an attack rate separately for both groups, then divide the exposed rate by the unexposed rate. Repeat for all five dishes.",
        "The highest relative risk is for **MOMO**: 100.0% exposed attack rate ÷ 33.3% unexposed attack rate = 3.0. Submit `FLAG{MOMO_3.0}`. Other dish RRs: IDLI 1.7, HALWA 1.4, DOSA 1.0, COFFEE 0.5."
      ]
    }
  ]
},
  // ---------------------------------------------------------------- 6
{
  "id": "lost-contigs",
  "order": 6,
  "title": "The Lost Contigs",
  "domain": "Bioinformatics",
  "difficulty": "Medium",
  "points": 250,
  "story": [
    "Six DNA contigs from one **linear** molecule have lost their assembly order. All sequences are already written 5′→3′.",
    "",
    "Join two contigs only when the **last three bases** of one exactly match the **first three bases** of the next. Use every contig once. There is one complete valid order.",
    "",
    "**Flag format:** `FLAG{S1_S2_S3_S4_S5_S6}` - enter the contig IDs in order, separated by underscores."
  ],
  "data": [
    "SEQUENCING RECORDS  (all sequences are 5′→3′)",
    "",
    "S1  TTCCGCAGCCCG",
    "S2  CCCACATGCAGG",
    "S3  GGTCTAGAGTAC",
    "S4  CTGCAACTCCCC",
    "S5  CCGACAATGCTG",
    "S6  TACTTGTAATTC"
  ],
  "answers": [
    "FLAG{S3_S6_S1_S5_S4_S2}",
    "S3_S6_S1_S5_S4_S2"
  ],
  "hints": [
    "Make two short lists for the six IDs: each contig’s first three bases and its last three bases. Look for exact matches between the lists.",
    "The first contig has a starting triplet that no other contig ends with. Start there, then follow the matching triplet from one contig to the next.",
    "The unique order is `S3 → S6 → S1 → S5 → S4 → S2`. Submit `FLAG{S3_S6_S1_S5_S4_S2}`."
  ],
  "match": "text",
  "maxWrongAttempts": 3,
  "variants": [
    {
      "data": [
        "SEQUENCING RECORDS  (all sequences are 5′→3′)",
        "",
        "S1  CCAACTCTCTGA",
        "S2  GATCGGCAACCA",
        "S3  GTCAGTCTTAAA",
        "S4  AAAGAAGACTCG",
        "S5  TCGGCCCGAGAT",
        "S6  GGACTCCGAGTC"
      ],
      "answers": [
        "FLAG{S6_S3_S4_S5_S2_S1}",
        "S6_S3_S4_S5_S2_S1"
      ],
      "hints": [
        "Make two short lists for the six IDs: each contig’s first three bases and its last three bases. Look for exact matches between the lists.",
        "The first contig has a starting triplet that no other contig ends with. Start there, then follow the matching triplet from one contig to the next.",
        "The unique order is `S6 → S3 → S4 → S5 → S2 → S1`. Submit `FLAG{S6_S3_S4_S5_S2_S1}`."
      ]
    },
    {
      "data": [
        "SEQUENCING RECORDS  (all sequences are 5′→3′)",
        "",
        "S1  TTGGGAACGGTA",
        "S2  TATTGTCTGAAA",
        "S3  GTAAGTAGCCTG",
        "S4  AAACCGTCCTTG",
        "S5  CTGCCGATACAA",
        "S6  GCTAGTAATTAT"
      ],
      "answers": [
        "FLAG{S6_S2_S4_S1_S3_S5}",
        "S6_S2_S4_S1_S3_S5"
      ],
      "hints": [
        "Make two short lists for the six IDs: each contig’s first three bases and its last three bases. Look for exact matches between the lists.",
        "The first contig has a starting triplet that no other contig ends with. Start there, then follow the matching triplet from one contig to the next.",
        "The unique order is `S6 → S2 → S4 → S1 → S3 → S5`. Submit `FLAG{S6_S2_S4_S1_S3_S5}`."
      ]
    },
    {
      "data": [
        "SEQUENCING RECORDS  (all sequences are 5′→3′)",
        "",
        "S1  GGTAAGCCAGCG",
        "S2  GACAGTTGTATC",
        "S3  GCGTAGCCGTGT",
        "S4  GGGTCTCAGCCT",
        "S5  CCTCCGAAGGAC",
        "S6  TGTAGGGCAGGG"
      ],
      "answers": [
        "FLAG{S1_S3_S6_S4_S5_S2}",
        "S1_S3_S6_S4_S5_S2"
      ],
      "hints": [
        "Make two short lists for the six IDs: each contig’s first three bases and its last three bases. Look for exact matches between the lists.",
        "The first contig has a starting triplet that no other contig ends with. Start there, then follow the matching triplet from one contig to the next.",
        "The unique order is `S1 → S3 → S6 → S4 → S5 → S2`. Submit `FLAG{S1_S3_S6_S4_S5_S2}`."
      ]
    },
    {
      "data": [
        "SEQUENCING RECORDS  (all sequences are 5′→3′)",
        "",
        "S1  CGTTAAGACGTT",
        "S2  GTTGTGCTGTGT",
        "S3  CGCCTGGGGGTG",
        "S4  GTGAGTCCACGT",
        "S5  CATCGATTGCAC",
        "S6  CACATCCGTCGC"
      ],
      "answers": [
        "FLAG{S5_S6_S3_S4_S1_S2}",
        "S5_S6_S3_S4_S1_S2"
      ],
      "hints": [
        "Make two short lists for the six IDs: each contig’s first three bases and its last three bases. Look for exact matches between the lists.",
        "The first contig has a starting triplet that no other contig ends with. Start there, then follow the matching triplet from one contig to the next.",
        "The unique order is `S5 → S6 → S3 → S4 → S1 → S2`. Submit `FLAG{S5_S6_S3_S4_S1_S2}`."
      ]
    }
  ]
},
  // ---------------------------------------------------------------- 7
{
  "id": "lac-operon",
  "order": 7,
  "title": "The Lac Operon Laboratory",
  "domain": "Gene Regulation",
  "difficulty": "Medium",
  "points": 200,
  "story": [
    "Five *E. coli* cultures were grown under different sugar conditions. The lab measures whether each culture produces **beta-galactosidase**.",
    "",
    "The lac operon is a group of *E. coli* genes used to process lactose. A repressor can block transcription by binding the operator. Lactose removes that block, while RNA polymerase binds the promoter to start transcription. When glucose is present, CAP-cAMP does not provide strong activation. For this puzzle, count beta-galactosidase as ON **only when lactose is present and glucose is absent**; all other conditions are OFF.",
    "",
    "For each culture, write `1` if the enzyme is produced and `0` if it is not. Read stages A–E in order.",
    "",
    "**Flag format:** `FLAG{FIVE_DIGITS}`."
  ],
  "data": [
    "FIVE CULTURE OBSERVATIONS",
    "",
    "STAGE A — Both lactose and glucose were added to the fresh growth medium before inoculation. The incubation temperature was held at 37 °C.",
    "STAGE B — Lactose was the sole sugar added to the medium; glucose was omitted. The same bacterial strain and aeration were used.",
    "STAGE C — The culture was maintained in sugar-free basal medium, with neither lactose nor glucose added. Growth was monitored for the same interval.",
    "STAGE D — Glucose was supplied as the carbon source, and no lactose was added. The inoculum was taken from the same starter culture.",
    "STAGE E — The culture received lactose, while the glucose supplement was withheld. Culture volume was kept constant."
  ],
  "answers": [
    "FLAG{01001}",
    "01001"
  ],
  "hints": [
    "Translate each lab note into two facts: was lactose added, and was glucose added? Phrases such as “sole sugar” and “sugar-free” are useful.",
    "A culture with glucose cannot be ON in this model. A culture without lactose also stays OFF. Look for the stages that meet both requirements.",
    "Stages A–E give beta-galactosidase states `01001`. Submit `FLAG{01001}`."
  ],
  "match": "text",
  "maxWrongAttempts": 3,
  "variants": [
    {
      "data": [
        "FIVE CULTURE OBSERVATIONS",
        "",
        "STAGE A — Lactose was the sole sugar added to the medium; glucose was omitted. The incubation temperature was held at 37 °C.",
        "STAGE B — Both lactose and glucose were added to the fresh growth medium before inoculation. The same bacterial strain and aeration were used.",
        "STAGE C — Glucose was supplied as the carbon source, and no lactose was added. Growth was monitored for the same interval.",
        "STAGE D — The culture was maintained in sugar-free basal medium, with neither lactose nor glucose added. The inoculum was taken from the same starter culture.",
        "STAGE E — The broth contained a mixture of lactose and glucose as carbon sources. Culture volume was kept constant."
      ],
      "answers": [
        "FLAG{10000}",
        "10000"
      ],
      "hints": [
        "Translate each lab note into two facts: was lactose added, and was glucose added? Phrases such as “sole sugar” and “sugar-free” are useful.",
        "A culture with glucose cannot be ON in this model. A culture without lactose also stays OFF. Look for the stages that meet both requirements.",
        "Stages A–E give beta-galactosidase states `10000`. Submit `FLAG{10000}`."
      ]
    },
    {
      "data": [
        "FIVE CULTURE OBSERVATIONS",
        "",
        "STAGE A — Both lactose and glucose were added to the fresh growth medium before inoculation. The incubation temperature was held at 37 °C.",
        "STAGE B — Glucose was supplied as the carbon source, and no lactose was added. The same bacterial strain and aeration were used.",
        "STAGE C — Lactose was the sole sugar added to the medium; glucose was omitted. Growth was monitored for the same interval.",
        "STAGE D — The culture was maintained in sugar-free basal medium, with neither lactose nor glucose added. The inoculum was taken from the same starter culture.",
        "STAGE E — The culture received lactose, while the glucose supplement was withheld. Culture volume was kept constant."
      ],
      "answers": [
        "FLAG{00101}",
        "00101"
      ],
      "hints": [
        "Translate each lab note into two facts: was lactose added, and was glucose added? Phrases such as “sole sugar” and “sugar-free” are useful.",
        "A culture with glucose cannot be ON in this model. A culture without lactose also stays OFF. Look for the stages that meet both requirements.",
        "Stages A–E give beta-galactosidase states `00101`. Submit `FLAG{00101}`."
      ]
    },
    {
      "data": [
        "FIVE CULTURE OBSERVATIONS",
        "",
        "STAGE A — The culture was maintained in sugar-free basal medium, with neither lactose nor glucose added. The incubation temperature was held at 37 °C.",
        "STAGE B — Lactose was the sole sugar added to the medium; glucose was omitted. The same bacterial strain and aeration were used.",
        "STAGE C — Glucose was supplied as the carbon source, and no lactose was added. Growth was monitored for the same interval.",
        "STAGE D — Both lactose and glucose were added to the fresh growth medium before inoculation. The inoculum was taken from the same starter culture.",
        "STAGE E — No lactose or glucose was supplied to this culture during the observation period. Culture volume was kept constant."
      ],
      "answers": [
        "FLAG{01000}",
        "01000"
      ],
      "hints": [
        "Translate each lab note into two facts: was lactose added, and was glucose added? Phrases such as “sole sugar” and “sugar-free” are useful.",
        "A culture with glucose cannot be ON in this model. A culture without lactose also stays OFF. Look for the stages that meet both requirements.",
        "Stages A–E give beta-galactosidase states `01000`. Submit `FLAG{01000}`."
      ]
    },
    {
      "data": [
        "FIVE CULTURE OBSERVATIONS",
        "",
        "STAGE A — Lactose was the sole sugar added to the medium; glucose was omitted. The incubation temperature was held at 37 °C.",
        "STAGE B — The culture was maintained in sugar-free basal medium, with neither lactose nor glucose added. The same bacterial strain and aeration were used.",
        "STAGE C — Both lactose and glucose were added to the fresh growth medium before inoculation. Growth was monitored for the same interval.",
        "STAGE D — The culture received lactose, while the glucose supplement was withheld. The inoculum was taken from the same starter culture.",
        "STAGE E — Glucose was supplied as the carbon source, and no lactose was added. Culture volume was kept constant."
      ],
      "answers": [
        "FLAG{10010}",
        "10010"
      ],
      "hints": [
        "Translate each lab note into two facts: was lactose added, and was glucose added? Phrases such as “sole sugar” and “sugar-free” are useful.",
        "A culture with glucose cannot be ON in this model. A culture without lactose also stays OFF. Look for the stages that meet both requirements.",
        "Stages A–E give beta-galactosidase states `10010`. Submit `FLAG{10010}`."
      ]
    }
  ]
},
  // ---------------------------------------------------------------- 8
{
  "id": "inheritance",
  "order": 8,
  "title": "The Inheritance Investigation",
  "domain": "Human Genetics",
  "difficulty": "Hard",
  "points": 350,
  "story": [
    "Use the pedigree image and inheritance guide to identify the inheritance pattern. Then match the clinical clue to the **one disease** in the ten-option database that fits both.",
    "",
    "**Clinical clue:** Affected boys develop progressive muscle weakness in early childhood and may have difficulty climbing stairs.",
    "",
    "**Flag format:** `FLAG{DISEASE_NAME}` - use underscores between the words."
  ],
  "referenceTitle": "Inheritance guide & disease database",
  "referenceContent": [...INHERITANCE_GUIDE, "", ...DISEASE_DATABASE].join("\n"),
  "image": "/pedigrees/inheritance-v1.svg",
  "answers": [
    "FLAG{DUCHENNE_MUSCULAR_DYSTROPHY}",
    "DUCHENNE_MUSCULAR_DYSTROPHY"
  ],
  "hints": [
    "Read the pedigree from the oldest generation to the youngest. Use the sex and shading of the symbols to identify who is affected and who is a carrier.",
    "Match the inheritance pattern to the database first. Then use the clinical clue or gene description to distinguish the candidates within that pattern.",
    "The disease matching both the pedigree and clinical clue is **DUCHENNE MUSCULAR DYSTROPHY**. Submit `FLAG{DUCHENNE_MUSCULAR_DYSTROPHY}`."
  ],
  "match": "text",
  "maxWrongAttempts": 3,
  "variants": [
    {
      "story": [
        "Use the pedigree image and inheritance guide to identify the inheritance pattern. Then match the clinical clue to the **one disease** in the ten-option database that fits both.",
        "",
        "**Clinical clue:** The disorder causes sickle-shaped red blood cells and recurrent painful episodes.",
        "",
        "**Flag format:** `FLAG{DISEASE_NAME}` - use underscores between the words."
      ],
      
      "image": "/pedigrees/inheritance-v2.svg",
      "answers": [
        "FLAG{SICKLE_CELL_DISEASE}",
        "SICKLE_CELL_DISEASE"
      ],
      "hints": [
        "Read the pedigree from the oldest generation to the youngest. Use the sex and shading of the symbols to identify who is affected and who is a carrier.",
        "Match the inheritance pattern to the database first. Then use the clinical clue or gene description to distinguish the candidates within that pattern.",
        "The disease matching both the pedigree and clinical clue is **SICKLE CELL DISEASE**. Submit `FLAG{SICKLE_CELL_DISEASE}`."
      ]
    },
    {
      "story": [
        "Use the pedigree image and inheritance guide to identify the inheritance pattern. Then match the clinical clue to the **one disease** in the ten-option database that fits both.",
        "",
        "**Clinical clue:** The patient has café-au-lait spots and multiple neurofibromas.",
        "",
        "**Flag format:** `FLAG{DISEASE_NAME}` - use underscores between the words."
      ],
      
      "image": "/pedigrees/inheritance-v3.svg",
      "answers": [
        "FLAG{NEUROFIBROMATOSIS_TYPE_1}",
        "NEUROFIBROMATOSIS_TYPE_1"
      ],
      "hints": [
        "Read the pedigree from the oldest generation to the youngest. Use the sex and shading of the symbols to identify who is affected and who is a carrier.",
        "Match the inheritance pattern to the database first. Then use the clinical clue or gene description to distinguish the candidates within that pattern.",
        "The disease matching both the pedigree and clinical clue is **NEUROFIBROMATOSIS TYPE 1**. Submit `FLAG{NEUROFIBROMATOSIS_TYPE_1}`."
      ]
    },
    {
      "story": [
        "Use the pedigree image and inheritance guide to identify the inheritance pattern. Then match the clinical clue to the **one disease** in the ten-option database that fits both.",
        "",
        "**Clinical clue:** The patient has elevated phenylalanine because phenylalanine hydroxylase activity is deficient.",
        "",
        "**Flag format:** `FLAG{DISEASE_NAME}` - use underscores between the words."
      ],
      
      "image": "/pedigrees/inheritance-v4.svg",
      "answers": [
        "FLAG{PHENYLKETONURIA}",
        "PHENYLKETONURIA"
      ],
      "hints": [
        "Read the pedigree from the oldest generation to the youngest. Use the sex and shading of the symbols to identify who is affected and who is a carrier.",
        "Match the inheritance pattern to the database first. Then use the clinical clue or gene description to distinguish the candidates within that pattern.",
        "The disease matching both the pedigree and clinical clue is **PHENYLKETONURIA**. Submit `FLAG{PHENYLKETONURIA}`."
      ]
    },
    {
      "story": [
        "Use the pedigree image and inheritance guide to identify the inheritance pattern. Then match the clinical clue to the **one disease** in the ten-option database that fits both.",
        "",
        "**Clinical clue:** Affected boys can develop episodes of red-cell breakdown after exposure to oxidative stress, including fava beans.",
        "",
        "**Flag format:** `FLAG{DISEASE_NAME}` - use underscores between the words."
      ],
      
      "image": "/pedigrees/inheritance-v5.svg",
      "answers": [
        "FLAG{G6PD_DEFICIENCY}",
        "G6PD_DEFICIENCY"
      ],
      "hints": [
        "Read the pedigree from the oldest generation to the youngest. Use the sex and shading of the symbols to identify who is affected and who is a carrier.",
        "Match the inheritance pattern to the database first. Then use the clinical clue or gene description to distinguish the candidates within that pattern.",
        "The disease matching both the pedigree and clinical clue is **G6PD DEFICIENCY**. Submit `FLAG{G6PD_DEFICIENCY}`."
      ]
    }
  ]
},
  // ---------------------------------------------------------------- 9
{
  "id": "primer-lab",
  "order": 9,
  "title": "The Primer Design Lab",
  "domain": "PCR & Primer Design",
  "difficulty": "Hard",
  "points": 350,
  "story": [
    "A researcher has six possible PCR primers, each 20 nucleotides long. Screen the candidates in two stages.",
    "",
    "**Stage 1:** Calculate the GC content of each primer and submit the three qualifying IDs in ascending order, separated by underscores (IDs only, no FLAG wrapper). A correct submission unlocks Stage 2.",
    "",
    "**Stage 2:** Use the target and melting-temperature rule revealed after Stage 1 to identify the primer that can bind and calculate its Tm.",
    "",
    "**Final flag format:** `FLAG{PRIMER_ID_TM}`."
  ],
  "data": [
    "STAGE 1 — SIX CANDIDATE PRIMERS (each is 20 nucleotides, 5′→3′)",
    "",
    "S1  5′-CTTGCCTAATACGGTGGAGA-3′",
    "S2  5′-TATAATTCGATAAAATCTAA-3′",
    "S3  5′-AGAGGTCGCATAATCCGTTC-3′",
    "S4  5′-CCGGCGCACGGCCGTAAGGG-3′",
    "S5  5′-ACTGTTACAGTCAAAATATT-3′",
    "S6  5′-AGAGGTGGCATAATCCGTTC-3′"
  ],
  "answers": [
    "FLAG{S6_60}",
    "S6_60"
  ],
  "stageOneAnswers": [
    "S1_S3_S6"
  ],
  "stageTwoData": "STAGE 2 — TARGET BINDING AND MELTING TEMPERATURE\n\nTARGET TEMPLATE (3′→5′):\n3′-ACGGATCATCTCCACCGTATTAGGCAAGGGCTAACGGCGGCCGCGTGCCGGCATTCCCATTGGGGA-5′\n\nA primer binds by complementary base pairing. The primer is written 5′→3′ and the template above is written 3′→5′, so compare the bases from left to right.\n\nFor this challenge, calculate the approximate melting temperature using the Wallace rule:\nTm (°C) = 2 × (A + T) + 4 × (G + C).\n\nAmong the three primers that passed Stage 1, identify the one complementary to the target and calculate its Tm.\n\nFINAL FLAG FORMAT: `FLAG{PRIMER_ID_TM}`.",
  "hints": [
    "For each 20-base sequence, count the G and C nucleotides together, then divide by the total number of bases.",
    "Exactly three candidates fall within the 40–60% window. After those IDs are accepted, the target sequence and Tm rule appear in Stage 2.",
    "Stage 1 accepts `S1_S3_S6`. Stage 2: the matching primer is `S6` and its Tm is `60°C`. Submit `FLAG{S6_60}`."
  ],
  "match": "text",
  "maxWrongAttempts": 3,
  "variants": [
    {
      "data": [
        "STAGE 1 — SIX CANDIDATE PRIMERS (each is 20 nucleotides, 5′→3′)",
        "",
        "S1  5′-GAATTAAAGTCCTTGGCCGT-3′",
        "S2  5′-CTTTTAATTAATAATTGTGT-3′",
        "S3  5′-TGCCGGTTCCTGAAATTAAG-3′",
        "S4  5′-GCGGAGGGCTGCGGGTCGCT-3′",
        "S5  5′-TGCCGGATCCTGAAATTAAG-3′",
        "S6  5′-TTCTCAAAGTTCATATCATA-3′"
      ],
      "answers": [
        "FLAG{S3_58}",
        "S3_58"
      ],
      "stageOneAnswers": [
        "S1_S3_S5"
      ],
      "stageTwoData": "STAGE 2 — TARGET BINDING AND MELTING TEMPERATURE\n\nTARGET TEMPLATE (3′→5′):\n3′-GTTCACTGACGGCCAAGGACTTTAATTCGCCCAGGCCGCGCCTCCCGACGCCCAGCGACCTAAGGG-5′\n\nA primer binds by complementary base pairing. The primer is written 5′→3′ and the template above is written 3′→5′, so compare the bases from left to right.\n\nFor this challenge, calculate the approximate melting temperature using the Wallace rule:\nTm (°C) = 2 × (A + T) + 4 × (G + C).\n\nAmong the three primers that passed Stage 1, identify the one complementary to the target and calculate its Tm.\n\nFINAL FLAG FORMAT: `FLAG{PRIMER_ID_TM}`.",
      "hints": [
        "For each 20-base sequence, count the G and C nucleotides together, then divide by the total number of bases.",
        "Exactly three candidates fall within the 40–60% window. After those IDs are accepted, the target sequence and Tm rule appear in Stage 2.",
        "Stage 1 accepts `S1_S3_S5`. Stage 2: the matching primer is `S3` and its Tm is `58°C`. Submit `FLAG{S3_58}`."
      ]
    },
    {
      "data": [
        "STAGE 1 — SIX CANDIDATE PRIMERS (each is 20 nucleotides, 5′→3′)",
        "",
        "S1  5′-CGCCACAAGCTCGTGTGTTT-3′",
        "S2  5′-TTTGTGTGCACGAACACCGC-3′",
        "S3  5′-AAATACGTATTAGATTTATT-3′",
        "S4  5′-TGCCAGCGCGCGCCGTGGCT-3′",
        "S5  5′-TTTGTGTGCTCGAACACCGC-3′",
        "S6  5′-CTTTAAGCTGATTTTCTTTA-3′"
      ],
      "answers": [
        "FLAG{S5_62}",
        "S5_62"
      ],
      "stageOneAnswers": [
        "S1_S2_S5"
      ],
      "stageTwoData": "STAGE 2 — TARGET BINDING AND MELTING TEMPERATURE\n\nTARGET TEMPLATE (3′→5′):\n3′-CGAAGGCGAAACACACGAGCTTGTGGCGTGCTGCCTATACGGTCGCGCGCGGCACCGACGGGTATT-5′\n\nA primer binds by complementary base pairing. The primer is written 5′→3′ and the template above is written 3′→5′, so compare the bases from left to right.\n\nFor this challenge, calculate the approximate melting temperature using the Wallace rule:\nTm (°C) = 2 × (A + T) + 4 × (G + C).\n\nAmong the three primers that passed Stage 1, identify the one complementary to the target and calculate its Tm.\n\nFINAL FLAG FORMAT: `FLAG{PRIMER_ID_TM}`.",
      "hints": [
        "For each 20-base sequence, count the G and C nucleotides together, then divide by the total number of bases.",
        "Exactly three candidates fall within the 40–60% window. After those IDs are accepted, the target sequence and Tm rule appear in Stage 2.",
        "Stage 1 accepts `S1_S2_S5`. Stage 2: the matching primer is `S5` and its Tm is `62°C`. Submit `FLAG{S5_62}`."
      ]
    },
    {
      "data": [
        "STAGE 1 — SIX CANDIDATE PRIMERS (each is 20 nucleotides, 5′→3′)",
        "",
        "S1  5′-TGTAAATATCTTTATCTTTT-3′",
        "S2  5′-GAACAAATCTGCTACAGCCC-3′",
        "S3  5′-CCGCCTACCCCGTCGGCAGG-3′",
        "S4  5′-CCCGACATCGTCTAAACAAG-3′",
        "S5  5′-GTTATACTTTTTGTACAGTT-3′",
        "S6  5′-GAACAAATCTGGTACAGCCC-3′"
      ],
      "answers": [
        "FLAG{S2_60}",
        "S2_60"
      ],
      "stageOneAnswers": [
        "S2_S4_S6"
      ],
      "stageTwoData": "STAGE 2 — TARGET BINDING AND MELTING TEMPERATURE\n\nTARGET TEMPLATE (3′→5′):\n3′-AAATAGTCCTTGTTTAGACGATGTCGGGAACCTACGGAGGCGGATGGGGCAGCCGTCCGTCTCCGC-5′\n\nA primer binds by complementary base pairing. The primer is written 5′→3′ and the template above is written 3′→5′, so compare the bases from left to right.\n\nFor this challenge, calculate the approximate melting temperature using the Wallace rule:\nTm (°C) = 2 × (A + T) + 4 × (G + C).\n\nAmong the three primers that passed Stage 1, identify the one complementary to the target and calculate its Tm.\n\nFINAL FLAG FORMAT: `FLAG{PRIMER_ID_TM}`.",
      "hints": [
        "For each 20-base sequence, count the G and C nucleotides together, then divide by the total number of bases.",
        "Exactly three candidates fall within the 40–60% window. After those IDs are accepted, the target sequence and Tm rule appear in Stage 2.",
        "Stage 1 accepts `S2_S4_S6`. Stage 2: the matching primer is `S2` and its Tm is `60°C`. Submit `FLAG{S2_60}`."
      ]
    },
    {
      "data": [
        "STAGE 1 — SIX CANDIDATE PRIMERS (each is 20 nucleotides, 5′→3′)",
        "",
        "S1  5′-TATTATACTCTTCTTTTAAT-3′",
        "S2  5′-TGAGGACACCCCCGCCGGGG-3′",
        "S3  5′-AATCTATCAGCACGGGTTTC-3′",
        "S4  5′-CTTTGGGCACGACTATCTAA-3′",
        "S5  5′-GTAAATATGCAAAGGATATT-3′",
        "S6  5′-CTTTGGCCACGACTATCTAA-3′"
      ],
      "answers": [
        "FLAG{S4_58}",
        "S4_58"
      ],
      "stageOneAnswers": [
        "S3_S4_S6"
      ],
      "stageTwoData": "STAGE 2 — TARGET BINDING AND MELTING TEMPERATURE\n\nTARGET TEMPLATE (3′→5′):\n3′-CTGAAGTAGAAACCCGTGCTGATAGATTTAGGTGGCGAACTCCTGTGGGGGCGGCCCCCCGTCTTC-5′\n\nA primer binds by complementary base pairing. The primer is written 5′→3′ and the template above is written 3′→5′, so compare the bases from left to right.\n\nFor this challenge, calculate the approximate melting temperature using the Wallace rule:\nTm (°C) = 2 × (A + T) + 4 × (G + C).\n\nAmong the three primers that passed Stage 1, identify the one complementary to the target and calculate its Tm.\n\nFINAL FLAG FORMAT: `FLAG{PRIMER_ID_TM}`.",
      "hints": [
        "For each 20-base sequence, count the G and C nucleotides together, then divide by the total number of bases.",
        "Exactly three candidates fall within the 40–60% window. After those IDs are accepted, the target sequence and Tm rule appear in Stage 2.",
        "Stage 1 accepts `S3_S4_S6`. Stage 2: the matching primer is `S4` and its Tm is `58°C`. Submit `FLAG{S4_58}`."
      ]
    }
  ]
},
  // ---------------------------------------------------------------- 10
  {
    id: "restriction-gel",
    order: 10,
    title: "The Restriction Gel Investigation",
    domain: "Restriction Mapping",
    difficulty: "Hard",
    points: 400,
    // ---- version 1 (the story, data, answers and hints below) ----
    story: [
      "A biotechnology lab has isolated an unknown **100 bp linear DNA** molecule and digested it separately with two unknown restriction enzymes, **X** and **Y**. The gel below shows the results. Use the gel together with the sequence to work out the **six-base recognition sequence** of each enzyme.",
      "",
      "**Reading the gel:** the lanes are a ladder (10 to 100 bp in 10 bp steps), the uncut DNA, the X digest, the Y digest and the X + Y double digest. Smaller fragments run farther down. In this simplified gel every fragment is a multiple of 10 bp and sits level with its ladder mark.",
      "",
      "**5' end label:** the original molecule carries a label on its **5' end**. In every lane, the fragment that contains the 5' end is drawn as `#####` and all other fragments as `=====`. This tells you which fragment comes first along the sequence.",
      "",
      "**Cutting rule:** each enzyme cuts immediately **after the first nucleotide** of its six-base recognition sequence (like `G^AATTC`). The DNA is linear and every site gives one cut. All sites of one enzyme have the same sequence, and X and Y recognise different sequences.",
      "",
      "**Your mission:** find the recognition sequence of enzyme X and of enzyme Y, both written 5' → 3'.",
      "",
      "**Flag format:** `FLAG{X_SEQUENCE_Y_SEQUENCE}` (for example `FLAG{GAATTC_AAGCTT}`).",
    ],
    data: [
      "SEQUENCE REFERENCE (5'→3', positions counted from the 5' end)",
      "",
      "  1  TGAAGCAACC CCGGGCCAAT TGGTTCAGAG TAAACTTCGA GATCTAGTCC  50",
      " 51  CGCTAGACGC CCGGGGAAGA AGATATCTAC CAAATAGGGA AATACCTGGG  100",
      "",
      "GEL",
      "",
      "          LADDER   UNCUT      X        Y      X + Y",
      "        +--[ ]---+--[ ]---+--[ ]---+--[ ]---+--[ ]---+",
      " 100 bp |  ===== |  ##### |        |        |        |",
      "  90 bp |  ===== |        |        |        |        |",
      "  80 bp |  ===== |        |        |        |        |",
      "  70 bp |  ===== |        |        |        |        |",
      "  60 bp |  ===== |        |        |  ===== |        |",
      "  50 bp |  ===== |        |  ===== |        |        |",
      "  40 bp |  ===== |        |  ===== |  ##### |  ===== |",
      "  30 bp |  ===== |        |        |        |  ===== |",
      "  20 bp |  ===== |        |        |        |  ===== |",
      "  10 bp |  ===== |        |  ##### |        |  ##### |",
      "        +--------+--------+--------+--------+--------+",
      "",
      "=====  DNA band      #####  band carrying the 5' end label",
    ],
    answers: ["FLAG{CCCGGG_AGATCT}", "CCCGGG_AGATCT"],
    hints: [
      "First work out how many fragments each digest produces, and check that the sizes in every lane add up to 100 bp. The number of fragments tells you how many cuts each enzyme makes.",
      "The size of the `#####` fragment (the one with the 5' end) is the position of the first cut: the base just before the cut is the **first base of the site**, so read that base and the next five from the sequence. Where an enzyme cuts twice, its two unlabelled fragments could be in either order - check which order the X + Y lane supports, and that the sequence repeats at both sites of that enzyme.",
      "X cuts after positions 10 and 60 and Y cuts after position 40. Reading six bases from each of those positions gives **CCCGGG** at both X sites and **AGATCT** at the Y site. The flag is `FLAG{CCCGGG_AGATCT}`.",
    ],
    match: "text",
    maxWrongAttempts: 3,
    // ---- versions 2 to 5: every team gets exactly one version of this challenge (see lib/variants.ts) ----
    variants: [
      {
        // version 2
        data: [
          "SEQUENCE REFERENCE (5'→3', positions counted from the 5' end)",
          "",
          "  1  GTGCTTGTAA AGACGGTATC CTCGATTGAA GGGGCTGAAC TCGAGCAAGG  50",
          " 51  TCGACGCTAG GATCCCGAAT AATCGCGGTT TATCGAGTGC TCGAGAACCC  100",
          "",
          "GEL",
          "",
          "          LADDER   UNCUT      X        Y      X + Y",
          "        +--[ ]---+--[ ]---+--[ ]---+--[ ]---+--[ ]---+",
          " 100 bp |  ===== |  ##### |        |        |        |",
          "  90 bp |  ===== |        |        |        |        |",
          "  80 bp |  ===== |        |        |        |        |",
          "  70 bp |  ===== |        |        |        |        |",
          "  60 bp |  ===== |        |        |  ##### |        |",
          "  50 bp |  ===== |        |  ===== |        |        |",
          "  40 bp |  ===== |        |  ##### |  ===== |  ##### |",
          "  30 bp |  ===== |        |        |        |  ===== |",
          "  20 bp |  ===== |        |        |        |  ===== |",
          "  10 bp |  ===== |        |  ===== |        |  ===== |",
          "        +--------+--------+--------+--------+--------+",
          "",
          "=====  DNA band      #####  band carrying the 5' end label",
        ],
        answers: ["FLAG{CTCGAG_GGATCC}", "CTCGAG_GGATCC"],
        hints: [
          "First work out how many fragments each digest produces, and check that the sizes in every lane add up to 100 bp. The number of fragments tells you how many cuts each enzyme makes.",
          "The size of the `#####` fragment (the one with the 5' end) is the position of the first cut: the base just before the cut is the **first base of the site**, so read that base and the next five from the sequence. Where an enzyme cuts twice, its two unlabelled fragments could be in either order - check which order the X + Y lane supports, and that the sequence repeats at both sites of that enzyme.",
          "X cuts after positions 40 and 90 and Y cuts after position 60. Reading six bases from each of those positions gives **CTCGAG** at both X sites and **GGATCC** at the Y site. The flag is `FLAG{CTCGAG_GGATCC}`.",
        ],
      },
      {
        // version 3
        data: [
          "SEQUENCE REFERENCE (5'→3', positions counted from the 5' end)",
          "",
          "  1  ATTCCCTTTC CATGGTGATT CGGACTGGAG TATGCTCTGC TCGAGGGGTC  50",
          " 51  GTCGGATAGC TGGGACGACC ATACTGGCCC CATGGATGTA GTGGTTGTGG  100",
          "",
          "GEL",
          "",
          "          LADDER   UNCUT      X        Y      X + Y",
          "        +--[ ]---+--[ ]---+--[ ]---+--[ ]---+--[ ]---+",
          " 100 bp |  ===== |  ##### |        |        |        |",
          "  90 bp |  ===== |        |        |        |        |",
          "  80 bp |  ===== |        |        |        |        |",
          "  70 bp |  ===== |        |  ===== |        |        |",
          "  60 bp |  ===== |        |        |  ===== |        |",
          "  50 bp |  ===== |        |        |        |        |",
          "  40 bp |  ===== |        |        |  ##### |  ===== |",
          "  30 bp |  ===== |        |        |        |  ===== |",
          "  20 bp |  ===== |        |  ===== |        |  ===== |",
          "  10 bp |  ===== |        |  ##### |        |  ##### |",
          "        +--------+--------+--------+--------+--------+",
          "",
          "=====  DNA band      #####  band carrying the 5' end label",
        ],
        answers: ["FLAG{CCATGG_CTCGAG}", "CCATGG_CTCGAG"],
        hints: [
          "First work out how many fragments each digest produces, and check that the sizes in every lane add up to 100 bp. The number of fragments tells you how many cuts each enzyme makes.",
          "The size of the `#####` fragment (the one with the 5' end) is the position of the first cut: the base just before the cut is the **first base of the site**, so read that base and the next five from the sequence. Where an enzyme cuts twice, its two unlabelled fragments could be in either order - check which order the X + Y lane supports, and that the sequence repeats at both sites of that enzyme.",
          "X cuts after positions 10 and 80 and Y cuts after position 40. Reading six bases from each of those positions gives **CCATGG** at both X sites and **CTCGAG** at the Y site. The flag is `FLAG{CCATGG_CTCGAG}`.",
        ],
      },
      {
        // version 4
        data: [
          "SEQUENCE REFERENCE (5'→3', positions counted from the 5' end)",
          "",
          "  1  TGATTATAGC ACATCCGTTT ATCAGAGTTA CCGGTAGGCA CCGGTCCATT  50",
          " 51  GCTCTACGAC CCACGCTAAG CCGGGTTAGC CATGGTAAAG TCATAGCGTA  100",
          "",
          "GEL",
          "",
          "          LADDER   UNCUT      X        Y      X + Y",
          "        +--[ ]---+--[ ]---+--[ ]---+--[ ]---+--[ ]---+",
          " 100 bp |  ===== |  ##### |        |        |        |",
          "  90 bp |  ===== |        |        |        |        |",
          "  80 bp |  ===== |        |  ##### |        |        |",
          "  70 bp |  ===== |        |        |        |        |",
          "  60 bp |  ===== |        |        |  ===== |        |",
          "  50 bp |  ===== |        |        |        |        |",
          "  40 bp |  ===== |        |        |        |  ===== |",
          "  30 bp |  ===== |        |        |  ##### |  ##### |",
          "  20 bp |  ===== |        |  ===== |        |  ===== |",
          "  10 bp |  ===== |        |        |  ===== |  ===== |",
          "        +--------+--------+--------+--------+--------+",
          "",
          "=====  DNA band      #####  band carrying the 5' end label",
        ],
        answers: ["FLAG{CCATGG_ACCGGT}", "CCATGG_ACCGGT"],
        hints: [
          "First work out how many fragments each digest produces, and check that the sizes in every lane add up to 100 bp. The number of fragments tells you how many cuts each enzyme makes.",
          "The size of the `#####` fragment (the one with the 5' end) is the position of the first cut: the base just before the cut is the **first base of the site**, so read that base and the next five from the sequence. Where an enzyme cuts twice, its two unlabelled fragments could be in either order - check which order the X + Y lane supports, and that the sequence repeats at both sites of that enzyme.",
          "X cuts after position 80 and Y cuts after positions 30 and 40. Reading six bases from each of those positions gives **CCATGG** at the X site and **ACCGGT** at both Y sites. The flag is `FLAG{CCATGG_ACCGGT}`.",
        ],
      },
      {
        // version 5
        data: [
          "SEQUENCE REFERENCE (5'→3', positions counted from the 5' end)",
          "",
          "  1  TTGTGCTAGT AATTGTAGTA TTATTTCATC CCGGGTGCGA ATATGGAGCG  50",
          " 51  CCTCAAGCCA ACCTTGCCAG GATCCTGTGC CCGGGTCGCC TAGGTGTGTT  100",
          "",
          "GEL",
          "",
          "          LADDER   UNCUT      X        Y      X + Y",
          "        +--[ ]---+--[ ]---+--[ ]---+--[ ]---+--[ ]---+",
          " 100 bp |  ===== |  ##### |        |        |        |",
          "  90 bp |  ===== |        |        |        |        |",
          "  80 bp |  ===== |        |        |        |        |",
          "  70 bp |  ===== |        |  ##### |        |        |",
          "  60 bp |  ===== |        |        |        |        |",
          "  50 bp |  ===== |        |        |  ===== |        |",
          "  40 bp |  ===== |        |        |        |  ===== |",
          "  30 bp |  ===== |        |  ===== |  ##### |  ##### |",
          "  20 bp |  ===== |        |        |  ===== |  ===== |",
          "  10 bp |  ===== |        |        |        |  ===== |",
          "        +--------+--------+--------+--------+--------+",
          "",
          "=====  DNA band      #####  band carrying the 5' end label",
        ],
        answers: ["FLAG{GGATCC_CCCGGG}", "GGATCC_CCCGGG"],
        hints: [
          "First work out how many fragments each digest produces, and check that the sizes in every lane add up to 100 bp. The number of fragments tells you how many cuts each enzyme makes.",
          "The size of the `#####` fragment (the one with the 5' end) is the position of the first cut: the base just before the cut is the **first base of the site**, so read that base and the next five from the sequence. Where an enzyme cuts twice, its two unlabelled fragments could be in either order - check which order the X + Y lane supports, and that the sequence repeats at both sites of that enzyme.",
          "X cuts after position 70 and Y cuts after positions 30 and 80. Reading six bases from each of those positions gives **GGATCC** at the X site and **CCCGGG** at both Y sites. The flag is `FLAG{GGATCC_CCCGGG}`.",
        ],
      },
    ],
  },
]
