export type ServiceCategory = "hands" | "feet";

export type ServiceItem = {
  id: string;
  name: string;
  category: ServiceCategory;
  description: string;
  priceCents: number;
  durationMinutes: number;
  active: boolean;
  sortOrder: number;
};

export const DEFAULT_SERVICES: ServiceItem[] = [
  { id: "manicure-tradicional", name: "Manicure essencial", category: "hands", description: "Cutilagem cuidadosa e esmaltação tradicional.", priceCents: 4500, durationMinutes: 60, active: true, sortOrder: 1 },
  { id: "esmaltacao-gel", name: "Esmaltação em gel", category: "hands", description: "Cor intensa e brilho de longa duração.", priceCents: 8000, durationMinutes: 90, active: true, sortOrder: 2 },
  { id: "blindagem-gel", name: "Blindagem em gel", category: "hands", description: "Camada de proteção para unhas naturais.", priceCents: 11000, durationMinutes: 105, active: true, sortOrder: 3 },
  { id: "alongamento-gel", name: "Alongamento em gel", category: "hands", description: "Extensão com acabamento delicado e personalizado.", priceCents: 19000, durationMinutes: 180, active: true, sortOrder: 4 },
  { id: "manutencao-gel", name: "Manutenção de alongamento", category: "hands", description: "Reposição e acabamento do alongamento.", priceCents: 14000, durationMinutes: 120, active: true, sortOrder: 5 },
  { id: "pedicure-tradicional", name: "Pedicure essencial", category: "feet", description: "Cuidado das unhas e esmaltação tradicional.", priceCents: 5000, durationMinutes: 60, active: true, sortOrder: 6 },
  { id: "esmaltacao-gel-pes", name: "Esmaltação em gel — pés", category: "feet", description: "Esmaltação em gel com acabamento uniforme.", priceCents: 7500, durationMinutes: 75, active: true, sortOrder: 7 },
  { id: "spa-pes", name: "Ritual spa dos pés", category: "feet", description: "Esfoliação, hidratação e cuidado das unhas.", priceCents: 8500, durationMinutes: 75, active: true, sortOrder: 8 },
];

export type WorkingDay = {
  day: number;
  closed: boolean;
  open: string;
  close: string;
};

export type StudioSettingsShape = {
  businessName: string;
  designerName: string;
  about: string;
  address: string;
  hours: WorkingDay[];
  signalRule: string;
  refundRule: string;
  lateRule: string;
  pixKey: string;
  videos: string[];
};

export const DEFAULT_SETTINGS: StudioSettingsShape = {
  businessName: "Nail Duda Momesso",
  designerName: "Duda Momesso",
  about: "Um espaço acolhedor para cuidar das mãos e dos pés com atenção aos detalhes, acabamento delicado e tempo reservado para você.",
  address: "Endereço a confirmar",
  hours: [
    { day: 0, closed: true, open: "09:00", close: "18:00" },
    { day: 1, closed: true, open: "09:00", close: "18:00" },
    { day: 2, closed: false, open: "09:00", close: "18:00" },
    { day: 3, closed: false, open: "09:00", close: "18:00" },
    { day: 4, closed: false, open: "09:00", close: "18:00" },
    { day: 5, closed: false, open: "09:00", close: "18:00" },
    { day: 6, closed: false, open: "09:00", close: "16:00" },
  ],
  signalRule: "Sinal de confirmação: valor a definir pela responsável.",
  refundRule: "Política de reembolso: informe aqui as condições aprovadas pelo estúdio.",
  lateRule: "Tolerância para atraso: a confirmar com o estúdio.",
  pixKey: "Chave Pix a informar",
  videos: [],
};

export const WEEK_DAYS = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"] as const;
export const STUDIO_TIME_ZONE = "America/Sao_Paulo";
