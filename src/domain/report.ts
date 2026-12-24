import { z } from 'zod';

export const CATEGORIES = ['buraco', 'iluminacao', 'lixo', 'calcada', 'sinalizacao', 'outro'] as const;
export const STATUSES = ['aberto', 'protocolado', 'resolvido'] as const;

export type Category = (typeof CATEGORIES)[number];
export type Status = (typeof STATUSES)[number];

export const CATEGORY_LABEL: Record<Category, string> = {
  buraco: 'Buraco na via',
  iluminacao: 'Iluminação pública',
  lixo: 'Lixo / entulho',
  calcada: 'Calçada danificada',
  sinalizacao: 'Sinalização',
  outro: 'Outro',
};

export const STATUS_LABEL: Record<Status, string> = {
  aberto: 'Aberto',
  protocolado: 'Protocolado',
  resolvido: 'Resolvido',
};

/** A report as stored in the backend (and the shape we push/pull). */
export type Report = {
  id: string;
  userId: string;
  category: Category;
  description: string;
  latitude: number;
  longitude: number;
  addressText: string | null;
  /** Path in the private Storage bucket, set once the photo is uploaded. */
  photoPath: string | null;
  status: Status;
  protocolNumber: string | null;
  createdAt: string;
  /** Client clock of the last edit. Used for last-write-wins. */
  updatedAt: string;
  /** Soft delete, so a deletion made offline can be synced. */
  deletedAt: string | null;
};

export type SyncState = 'synced' | 'pending';

/** A report as kept on the device: the backend shape plus sync bookkeeping. */
export type LocalReport = Report & {
  /** Photo saved on the device that may not be uploaded yet. */
  localPhotoUri: string | null;
  syncState: SyncState;
  /** False until the backend has accepted the row at least once. */
  everSynced: boolean;
  syncAttempts: number;
  nextAttemptAt: string | null;
  lastError: string | null;
};

export const reportFormSchema = z
  .object({
    category: z.enum(CATEGORIES, { error: 'Escolha uma categoria' }),
    description: z
      .string()
      .trim()
      .min(3, 'Descreva o problema em poucas palavras')
      .max(500, 'Máximo de 500 caracteres'),
    latitude: z.number({ error: 'Localização obrigatória' }).min(-90).max(90),
    longitude: z.number({ error: 'Localização obrigatória' }).min(-180).max(180),
    addressText: z.string().max(200).nullable(),
    status: z.enum(STATUSES),
    protocolNumber: z
      .string()
      .trim()
      .max(50, 'Máximo de 50 caracteres')
      .nullable()
      .transform((v) => (v ? v : null)),
  })
  .refine((v) => v.status === 'aberto' || !!v.protocolNumber, {
    path: ['protocolNumber'],
    error: 'Informe o número do protocolo da prefeitura',
  });

export type ReportFormInput = z.input<typeof reportFormSchema>;
export type ReportFormValues = z.output<typeof reportFormSchema>;
