import { reportFormSchema, type ReportFormInput } from '../report';

const valid: ReportFormInput = {
  category: 'iluminacao',
  description: '  Poste apagado há uma semana  ',
  latitude: -23.55,
  longitude: -46.63,
  addressText: null,
  status: 'aberto',
  protocolNumber: null,
};

describe('reportFormSchema', () => {
  it('accepts a valid report and trims the description', () => {
    const result = reportFormSchema.parse(valid);
    expect(result.description).toBe('Poste apagado há uma semana');
  });

  it('requires a category', () => {
    const result = reportFormSchema.safeParse({ ...valid, category: undefined });
    expect(result.success).toBe(false);
  });

  it('rejects a description that is too short', () => {
    const result = reportFormSchema.safeParse({ ...valid, description: ' a ' });
    expect(result.success).toBe(false);
  });

  it('rejects coordinates out of range or missing', () => {
    expect(reportFormSchema.safeParse({ ...valid, latitude: 91 }).success).toBe(false);
    expect(reportFormSchema.safeParse({ ...valid, longitude: undefined }).success).toBe(false);
  });

  it('requires the city protocol once the report is protocolled or resolved', () => {
    const result = reportFormSchema.safeParse({ ...valid, status: 'protocolado', protocolNumber: '' });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues[0].path).toEqual(['protocolNumber']);

    expect(reportFormSchema.safeParse({ ...valid, status: 'protocolado', protocolNumber: '2026-123' }).success).toBe(true);
  });

  it('normalizes an empty protocol to null', () => {
    expect(reportFormSchema.parse({ ...valid, protocolNumber: '   ' }).protocolNumber).toBeNull();
  });
});
