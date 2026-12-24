import type { Category, Status } from '@/domain/report';
import type { IconName } from '@/ui/components';
import type { Tone } from '@/ui/theme';

/** Visual metadata for the domain enums (labels stay in the domain). */
export const CATEGORY_ICON: Record<Category, IconName> = {
  buraco: { ios: 'road.lanes', android: 'edit_road' },
  iluminacao: { ios: 'lightbulb.fill', android: 'lightbulb' },
  lixo: { ios: 'trash.fill', android: 'delete' },
  calcada: { ios: 'figure.walk', android: 'directions_walk' },
  sinalizacao: { ios: 'exclamationmark.triangle.fill', android: 'warning' },
  outro: { ios: 'ellipsis.circle.fill', android: 'more_horiz' },
};

/** Aberto = still needs the citizen to call 156; protocolado = with the city; resolvido = done. */
export const STATUS_TONE: Record<Status, Tone> = {
  aberto: 'warning',
  protocolado: 'info',
  resolvido: 'success',
};

export const STATUS_HINT: Record<Status, string> = {
  aberto: 'Ainda não foi informado à prefeitura.',
  protocolado: 'Você abriu o chamado na prefeitura (156).',
  resolvido: 'A prefeitura resolveu o problema.',
};
