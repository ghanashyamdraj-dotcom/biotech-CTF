import 'server-only' // keeps this file out of the browser - do not remove this line
import type { Challenge } from '@/lib/types'

/**
 * ============================================================================
 *  BREACH AT LAB 7 - ALL CHALLENGE CONTENT LIVES IN THIS ONE FILE
 * ============================================================================
 *  Edit the text, answers, points and hints below, save, and redeploy.
 *  Read CONTENT_GUIDE.md first - it explains every field with examples.
 *
 *  Quick rules
 *   - Keep the commas, quotes and brackets exactly as they are.
 *   - Text goes between double quotes "like this". To type a double quote
 *     inside text, write \"  (backslash first).
 *   - `story` and `data` can be one string, or a list of lines (see challenge 4).
 *   - Every challenge needs exactly THREE hints. Hint 3 reveals the answer.
 *   - `answers` = the correct answer first, then every spelling you also accept.
 *   - After editing run:  npm run check:content   (and  npm test )
 *
 *  Answers and hints never reach the browser until a team has earned them.
 * ============================================================================
 */
export const challenges: Challenge[] = [
  // ---------------------------------------------------------------- 1
  {
    id: "revcomp",
    order: 1,
    title: "The DNA Decoder",
    domain: "Molecular Biology",
    difficulty: "Easy",
    points: 100,
    story:
      "A strand recovered from Lab 7's freezer: `5'-ATGCGTACCTGA-3'`. Submit its reverse complement, written 5'→3'.",
    match: "sequence",
    answers: ["TCAGGTACGCAT"],
    hints: [
      "Pair A–T and G–C.",
      "Complement every base, then reverse the order so it reads 5'→3'.",
      "The answer is `TCAGGTACGCAT`.",
    ],
  },

  // ---------------------------------------------------------------- 2
  {
    id: "orf",
    order: 2,
    title: "The Hidden Gene",
    domain: "Protein Biology",
    difficulty: "Easy",
    points: 100,
    story:
      "This scrap of DNA contains a short gene. Find the first start codon, translate until the first in-frame stop, and submit the protein in one-letter code (include the initial M).",
    data: "CCTTAGGCATGGCTGGAATTTGCGATAACGCATAAGGCT",
    match: "text",
    answers: ["MAGICDNA"],
    hints: [
      "Translation starts at the first ATG, not at the first base.",
      "Read in triplets from ATG until TAA/TAG/TGA; use the standard codon table.",
      "The answer is `MAGICDNA`.",
    ],
  },

  // ---------------------------------------------------------------- 3
  {
    id: "ecori",
    order: 3,
    title: "The EcoRI Trap",
    domain: "Genetic Engineering",
    difficulty: "Easy",
    points: 150,
    story:
      "Lab 7 digested this linear fragment (top strand shown) with EcoRI. What is the length, in nucleotides, of the **largest** top-strand fragment?",
    data: "CCTAGGAATTCTTACCGGATCCATGGAATTCAAT",
    match: "number",
    answers: ["20"],
    tolerance: { abs: 0 }, // must be exactly 20
    hints: [
      "EcoRI recognises GAATTC and cuts between G and A (G^AATTC).",
      "Find every site, cut after the G, and count. GGATCC is BamHI, a decoy.",
      "The answer is `20`.",
    ],
  },

  // ---------------------------------------------------------------- 4
  {
    id: "pcr",
    order: 4,
    title: "The PCR Crime Scene",
    domain: "Lab Troubleshooting",
    difficulty: "Medium",
    points: 150,
    story: [
      "Every PCR using Lab 7's old reagent kit fails (no band, even with positive-control template). Four rescue reactions are run, each identical to the failed setup except ONE reagent swapped for a freshly opened stock:",
      "",
      "- R1: fresh Taq polymerase → no band",
      "- R2: fresh dNTP mix → no band",
      "- R3: fresh MgCl₂ → strong band at the expected size",
      "- R4: fresh primers → no band",
      "",
      "Template and thermal cycler are verified. Which old reagent stock was faulty?",
    ],
    match: "text",
    answers: ["MgCl2", "magnesium chloride", "magnesium", "Mg2+", "Mg"],
    hints: [
      "Each rescue reaction changes exactly one variable.",
      "Only replacing the faulty stock can restore the band. Which cofactor does DNA polymerase need?",
      "The answer is `MgCl2`.",
    ],
  },

  // ---------------------------------------------------------------- 5
  {
    id: "ladder",
    order: 5,
    title: "The Ladder Clue",
    domain: "Biotech Techniques",
    difficulty: "Medium",
    points: 200,
    story:
      "On an agarose gel the ladder bands run: 1000 bp at 20 mm, 500 bp at 32 mm, 250 bp at 44 mm. Lab 7's mystery band ran 56 mm. Estimate its size in bp.",
    match: "number",
    answers: ["125"],
    tolerance: { abs: 5 }, // 120 - 130 accepted
    hints: [
      "Migration distance is roughly linear in **log(size)**, not size.",
      "Here every extra 12 mm halves the fragment size.",
      "The answer is `125`.",
    ],
  },

  // ---------------------------------------------------------------- 6
  {
    id: "colonies",
    order: 6,
    title: "The Colony Count",
    domain: "Microbiology",
    difficulty: "Medium",
    points: 200,
    story:
      "Fermenter broth was serially diluted and 0.1 mL of each dilution plated. Counts: 10⁻⁵ → TNTC (>300); 10⁻⁶ → 156 colonies; 10⁻⁷ → 14 colonies. What was the original concentration in CFU/mL? Submit in e-notation (e.g. `3.2e7`).",
    match: "number",
    answers: ["1.56e9", "1560000000", "1.56x10^9"],
    tolerance: { rel: 0.01 }, // within 1 %
    hints: [
      "Only plates with 30–300 colonies are statistically valid.",
      "CFU/mL = colonies ÷ (dilution × volume plated).",
      "The answer is `1.56e9`.",
    ],
  },

  // ---------------------------------------------------------------- 7
  {
    id: "plasmid",
    order: 7,
    title: "The Survivor's Plasmid",
    domain: "Genetic Engineering",
    difficulty: "Medium",
    points: 200,
    story:
      "An insert was ligated into the BamHI site of pBR322, which lies inside the tetracycline-resistance gene. Transformants are replica-plated. On which antibiotic will **recombinant** colonies fail to grow?",
    match: "text",
    answers: ["tetracycline", "tet"],
    hints: [
      "pBR322 carries two antibiotic-resistance genes.",
      "Inserting DNA into a gene disrupts it (insertional inactivation).",
      "The answer is `tetracycline`.",
    ],
  },

  // ---------------------------------------------------------------- 8
  {
    id: "operon",
    order: 8,
    title: "The Silent Operon",
    domain: "Gene Regulation",
    difficulty: "Hard",
    points: 250,
    story: [
      "For each *E. coli* strain write 1 if β-galactosidase is substantially expressed, 0 if not (basal or none). Submit the six digits in order A–F.",
      "",
      "- **A:** wild type, lactose present, no glucose",
      "- **B:** lacI⁻ (no functional repressor), no lactose, no glucose",
      "- **C:** lacOᶜ (operator cannot bind repressor), no lactose, no glucose",
      "- **D:** lacIˢ (repressor cannot bind allolactose), lactose present, no glucose",
      "- **E:** wild type, lactose present, high glucose",
      "- **F:** lacZ⁻ (nonsense mutation), lactose present, no glucose",
    ],
    match: "exact",
    answers: ["111000"],
    hints: [
      "Allolactose inactivates the repressor; the operator is where the repressor binds.",
      "Full expression also needs cAMP–CAP, and glucose lowers cAMP. A lacZ⁻ strain makes no functional enzyme whatever the transcription level.",
      "The answer is `111000`.",
    ],
  },

  // ---------------------------------------------------------------- 9
  {
    id: "outbreak",
    order: 9,
    title: "The Outbreak Sequencer",
    domain: "Bioinformatics",
    difficulty: "Hard",
    points: 300,
    story:
      "Download `outbreak_samples.fasta`. It holds the reference gene `REF_lab7` and 8 patient isolates. Exactly one isolate carries a point mutation that creates a **premature in-frame stop codon**. Submit that isolate's ID.",
    files: ["/files/outbreak_samples.fasta"],
    match: "text",
    // The first answer is printed by `npm run generate:fasta`; the rest are accepted spellings.
    answers: ["ISO_06", "ISO 06", "ISO-06", "ISO06"],
    hints: [
      "Translate every sequence in the same reading frame as the reference, starting at ATG.",
      "Look for a stop codon (TAA/TAG/TGA) appearing earlier than in the reference, in frame.",
      "The answer is `ISO_06`.",
    ],
  },

  // ---------------------------------------------------------------- 10
  {
    id: "cipher",
    order: 10,
    title: "The DNA Cipher",
    domain: "Synthetic Biology / Logic",
    difficulty: "Hard",
    points: 300,
    story:
      "Lab 7's intruder stored a password in synthetic DNA using a 2-bit code. Decode it.",
    data: "CAGACACCCATACAGCCCGA",
    match: "text",
    answers: ["HELIX"],
    hints: [
      "Four bases can encode 2 bits each.",
      "A=00, C=01, G=10, T=11; every 4 bases make 1 byte, and each byte is an ASCII character.",
      "The answer is `HELIX`.",
    ],
  },
]
