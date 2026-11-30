import type { StepId } from "@/lib/interview/engine";
import type { Lang } from "@/lib/types";

/** Typed answers for the two demo people. Each answer is fed to the same pipeline as speech. */
export interface DemoPerson {
  id: "widow-ta" | "worker-hi";
  lang: Lang;
  answers: Partial<Record<StepId, string>>;
}

export const DEMO_PEOPLE: readonly DemoPerson[] = [
  {
    // A Tamil-speaking widow in Tamil Nadu whose pension stopped; she does not know the application number.
    id: "widow-ta",
    lang: "ta",
    answers: {
      story: "என் கணவர் இறந்த பிறகு எனக்கு விதவை ஓய்வூதியம் வந்தது. இப்போது ஆறு மாதமாக ஓய்வூதியம் நின்றுவிட்டது.",
      state: "தமிழ்நாடு",
      district: "மதுரை",
      monthYear: "மார்ச் 2025",
      applicationNumber: "தெரியாது",
      name: "லட்சுமி",
      relationType: "கணவர்",
      relationName: "முருகன்",
      village: "கோட்டூர்",
      bpl: "ஆம்",
      confirm: "ஆம்",
    },
  },
  {
    // A Hindi-speaking migrant worker in Chennai whose ration card application is stuck.
    // The office is in Tamil Nadu, so the application comes out in Tamil and English; read-back is in Hindi.
    id: "worker-hi",
    lang: "hi",
    answers: {
      story: "मैं चेन्नई में काम करता हूँ। मैंने राशन कार्ड के लिए आवेदन दिया था लेकिन अभी तक कार्ड नहीं मिला।",
      state: "तमिलनाडु",
      district: "चेन्नई",
      monthYear: "जनवरी 2025",
      applicationNumber: "RC-2025-4512",
      name: "राजेश कुमार",
      relationType: "पिता",
      relationName: "सुरेश कुमार",
      village: "वार्ड 37, पेरम्बूर",
      bpl: "नहीं",
      confirm: "हाँ",
    },
  },
];

export function demoPerson(id: string): DemoPerson | undefined {
  return DEMO_PEOPLE.find((p) => p.id === id);
}
