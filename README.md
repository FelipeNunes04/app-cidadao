# Cidadão Ativo

App para registrar problemas da cidade (buraco, poste apagado, lixo, calçada quebrada) com foto e localização, **mesmo sem internet**, e acompanhar o protocolo até a prefeitura resolver.

React Native + TypeScript (Expo SDK 58, Expo Router), Supabase (Auth, Postgres com RLS, Storage) e SQLite no aparelho.

> **Download:** [APK Android (v1.0.0)](https://github.com/FelipeNunes04/app-cidadao/releases/download/v1.0.0/cidadao-ativo-v1.0.0.apk). Crie uma conta na própria tela de login, sem confirmação de e-mail. No iOS, rode localmente (veja "Como rodar").

---

## 1. O problema e para quem é

**Público:** moradores que querem cobrar a prefeitura por problemas do bairro. Muitas vezes são pessoas que já ligam para o 156 ou participam de grupos e associações de moradores.

**Dor:** a pessoa vê o problema na rua, mas registrar depois é trabalhoso. A foto se perde na galeria, ninguém lembra o endereço exato, o número do protocolo fica num print do WhatsApp e não dá para saber se o caso foi resolvido. Na rua, o sinal também costuma ser ruim.

**O que o app faz:**
1. Registra em poucos segundos com foto, GPS, endereço aproximado, categoria e descrição. Funciona offline.
2. Guarda o **número do protocolo** da prefeitura e o andamento: aberto → protocolado → resolvido.
3. Mantém um histórico pessoal, que serve de prova na hora de cobrar ("registrei esse buraco há 3 meses, protocolo X").

## 2. Principais decisões

| Decisão | Por quê |
|---|---|
| **Expo (managed) + Expo Router** | Build de iOS e Android pelo EAS, APK fácil de distribuir e rotas tipadas. A pasta `ios/android` é gerada (CNG) e não é editada à mão. |
| **Supabase** | Auth, Postgres e Storage prontos, com segurança declarada no banco (RLS). Assim o tempo foi para o que diferencia o app: offline e sincronização. |
| **Offline-first: a UI sempre lê do SQLite** | Online e offline seguem o mesmo caminho de código. A rede só sincroniza o banco local. Não existe "modo offline" separado para manter. |
| **Fila implícita por linha (`sync_state = pending`)** em vez de um log de operações | Várias edições offline do mesmo registro viram um único envio. É simples de raciocinar e de testar. |
| **UUID gerado no aparelho** | Permite criar offline sem colisão e sem trocar o id depois da sincronização. |
| **Soft delete (`deleted_at`)** | Uma exclusão feita offline também precisa ser sincronizada. Um registro que nunca chegou ao servidor é apagado direto. |
| **Last-write-wins por `updated_at`**, no app e num trigger no Postgres | Basta para um app pessoal, em que o mesmo usuário raramente edita em dois aparelhos ao mesmo tempo. |
| **Cursor de pull pelo relógio do servidor** (`server_updated_at`, com janela de sobreposição de 30s) | Não depende do relógio do celular para buscar mudanças, e reaplicar uma linha é inofensivo. |
| **TanStack Query** com `networkMode: 'always'` | Cache e estados de carregando/erro prontos. O modo `always` impede que as queries locais fiquem pausadas quando o aparelho está offline. |
| **react-hook-form + zod** | O mesmo schema valida o formulário e gera os tipos TypeScript. |
| **Motor de sync sem dependências** (`src/sync/syncEngine.ts`) | SQLite e Supabase entram por interfaces, então a parte mais crítica é testada sem banco nem rede. |

### O que ficou de fora (de propósito)
- Mapa público com os registros de outras pessoas e "também vi" (votos), o que exigiria moderação e políticas de leitura pública.
- Integração direta com APIs de prefeituras: cada cidade tem um sistema diferente.
- Notificações push ("seu protocolo fez 30 dias").
- Resolução de conflito campo a campo, ou CRDT.
- Paginação da lista: o volume de registros por pessoa é pequeno.
- Remoção da foto antiga no Storage quando o usuário troca a foto de um registro.
- Exclusão de conta pelo app (LGPD), recuperação de senha e login social.

## 3. Modelo de dados

```
reports (Postgres)                         reports (SQLite, no aparelho)
─────────────────────────────              ─────────────────────────────
id               uuid  PK (gerado no app)  mesmas colunas +
user_id          uuid  FK auth.users       local_photo_uri   foto ainda não enviada
category         text  (enum por check)    sync_state        'synced' | 'pending'
description      text  3..500              ever_synced       0/1
latitude         float8                    sync_attempts     backoff exponencial
longitude        float8                    next_attempt_at
address_text     text  ≤200                last_error
photo_path       text  (Storage)
status           text  aberto|protocolado|resolvido   meta(key, value)
protocol_number  text  ≤50                 cursor de pull por usuário
created_at       timestamptz
updated_at       timestamptz  (relógio do app, LWW)
deleted_at       timestamptz  (soft delete)
server_updated_at timestamptz (relógio do servidor, cursor)
```

- Migrations: `supabase/migrations/0001_init.sql` (servidor) e `src/data/db.ts` (SQLite, versionado por `PRAGMA user_version`).
- Fotos: bucket privado `report-photos/<user_id>/<report_id>-<timestamp>.jpg`.

### Como a sincronização funciona
```
salvar/editar/excluir ──► SQLite (sync_state = pending) ──► UI atualiza na hora
                                     │
gatilhos: abrir o app, voltar ao app, conexão voltar, puxar para atualizar, a cada 30s
                                     ▼
            PUSH  para cada linha pendente (já passou o backoff):
                  1. envia a foto ao Storage (se houver uma nova)
                  2. upsert da linha (o trigger ignora a escrita se o servidor tiver versão mais nova)
                  3. marca 'synced' só se a linha não foi editada durante o envio
                  falhou → sync_attempts++, next_attempt_at = agora + 10s·2^n (máx. 10min)
            PULL  linhas com server_updated_at > cursor
                  aplica se não houver edição local mais nova; exclusões removem a linha local
```

## 4. Cuidados de segurança

- **Sessão:** o refresh token fica no **Keychain (iOS) e no Keystore (Android)** via `expo-secure-store`, com `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`: não vai para backups nem para outro aparelho. Como alguns Keychains limitam o tamanho de cada item, o valor é dividido em pedaços (`src/lib/secureStorage.ts`, com testes). Nada de token no AsyncStorage. O refresh automático só roda com o app em primeiro plano. **Offline com o token expirado**, o app mantém a sessão salva em vez de deslogar (`src/features/auth/restoreSession.ts`): só um refresh rejeitado pelo servidor, ou o logout, encerra a sessão.
- **Autorização no banco, não no app:** **RLS** em `reports` e no Storage. Cada usuário só lê e escreve as próprias linhas e a própria pasta de fotos. O trigger impede trocar o `user_id` ou o `created_at` de um registro. Não existe policy de DELETE.
- **Segredos:** o app só leva a URL e a chave **publishable/anon**, que é pública por design. A proteção real é o RLS. A `service_role` nunca entra no app. O `.env` fica fora do git (`.env.example` documenta as variáveis).
- **Fotos:** bucket privado, leitura por **URL assinada de 1 hora**, limite de 5 MB e só `image/jpeg`. Antes do envio, a foto é reduzida para no máximo 1280 px (nunca ampliada) e recodificada em JPEG, e **o arquivo enviado não tem EXIF**. Verificado no iOS 27: uma foto com GPS, marca/modelo do aparelho e data saiu sem nenhum desses campos.
- **Localização:** a permissão é pedida só na hora de registrar, e só "durante o uso". Não existe rastreamento em segundo plano, e o `ACCESS_BACKGROUND_LOCATION` está bloqueado no Android. O microfone também não é pedido.
- **Logout:** apaga o SQLite e as fotos locais. Se ainda houver registros não enviados, o app avisa antes de sair.
- **Validação dupla:** zod no app e `check constraints` no Postgres.
- **LGPD:** foto e localização são dados pessoais. Para produção ainda faltam exclusão de conta, política de privacidade e prazo de retenção (veja "o que ficou de fora").

## 5. Como medir o sucesso

**Métrica norte:** registros que chegam a **protocolo** por mês. Mostra que o app de fato ajudou o cidadão a cobrar a prefeitura.

| Etapa | Métrica |
|---|---|
| Ativação | % de contas que fazem o 1º registro em até 24h; tempo do "+" até salvar (meta: menos de 30s) |
| Engajamento | Registros por usuário ativo por mês; retenção D7 e D30 |
| Valor entregue | % dos registros que viram "protocolado"; % que viram "resolvido"; tempo médio até a resolução |
| Saúde técnica | % de registros offline sincronizados em até 24h; taxa de falha de sync; sessões sem crash |
| Negócio | Problemas **privados** (calçada do lote, fiação, vazamento) podem virar demanda de serviço para profissionais verificados da Gisul. Medir a conversão "registro → pedido de orçamento" valida esse canal de aquisição. |

Instrumentação sugerida: eventos `report_created` (com `offline: true/false`), `report_status_changed`, `sync_failed` e `photo_attached`, num PostHog ou Amplitude, sem enviar foto nem coordenadas exatas.

---

## Como rodar

### 1. Backend (Supabase, cerca de 5 minutos)
1. Crie um projeto em [supabase.com](https://supabase.com).
2. No **SQL Editor**, execute `supabase/migrations/0001_init.sql`.
3. Em **Authentication → Sign In / Providers → Email**, desligue **Confirm email** para testar mais rápido (ou mantenha ligado e confirme pelo e-mail).
4. Copie a **Project URL** e a **publishable (anon) key** em **Project Settings → API**.

### 2. App
```bash
cp .env.example .env        # preencha a URL e a chave
npm install
npx expo run:ios            # ou: npx expo run:android
```
> O app usa módulos nativos (SQLite, SecureStore, câmera), por isso roda em **development build** (`expo run:*` ou `eas build --profile development`) e não no Expo Go.

### 3. Builds
```bash
eas build --profile preview --platform android   # APK instalável (variáveis públicas vêm do ambiente "preview" do EAS)
eas build --profile preview --platform ios       # build para o simulador iOS
```
O APK da v1.0.0 foi gerado localmente (`npx expo prebuild -p android && cd android && ./gradlew assembleRelease`), porque a cota gratuita do EAS Build do mês tinha acabado.

### Qualidade
```bash
npm test          # Jest + Testing Library
npm run typecheck # tsc --noEmit
npm run lint      # ESLint (expo)
```

## Testes

Escolhi testar o que, se quebrar, **perde dados do usuário ou vaza a sessão**:

| Arquivo | O que cobre |
|---|---|
| `src/sync/__tests__/syncEngine.test.ts` | Foto antes da linha; sem reenvio de foto; backoff e isolamento de falhas; exclusão offline; edição durante o envio continua pendente; pull com cursor; exclusão vinda de outro aparelho; regras de last-write-wins |
| `src/features/auth/__tests__/restoreSession.test.ts` | Abrir o app **offline com o token expirado** mantém a sessão salva (em vez de mandar para o login); um refresh rejeitado pelo servidor desloga |
| `src/lib/__tests__/secureStorage.test.ts` | Sessão maior que um item do Keychain; limpeza de pedaços antigos; escrita parcial tratada como "sem sessão"; chaves válidas |
| `src/domain/__tests__/report.test.ts` | Regras do formulário: categoria, descrição, coordenadas, protocolo obrigatório quando "protocolado" |
| `src/features/reports/__tests__/ReportListView.test.tsx` | Estados carregando, vazio, erro e lista, e o selo "Aguardando envio" |

### Verificação manual de ponta a ponta (simulador iOS 27.2, Xcode 27.3, conduzida com Maestro)
- [x] Cadastro → lista vazia → novo registro com GPS, endereço, foto da galeria e categoria → enviado ao Supabase (linha + foto no Storage).
- [x] **Servidor inacessível:** criar um registro, editar outro (protocolado + nº do protocolo), criar e excluir um terceiro → todos ficam "Aguardando envio" e nada chega ao servidor → servidor de volta → tudo sincroniza sozinho, e o registro criado e excluído offline nunca chega ao servidor.
- [x] Exclusão online vira soft delete no servidor.
- [x] Logout apaga o banco e as fotos do aparelho; um novo login traz os registros de volta do servidor, com a foto por URL assinada.
- [x] Sessão restaurada do Keychain ao reabrir o app.
- [x] Backend testado por script com dois usuários: RLS de leitura e escrita, trigger last-write-wins, constraints, bucket privado e policies do Storage.
- [ ] Modo avião num aparelho físico (no simulador, a queda foi simulada apontando o app para um servidor inacessível).
- [x] **Token expirado + sem servidor:** com a validade do JWT reduzida para 60s, o app reabriu offline direto na lista. Antes da correção, caía no login. Com a conexão de volta, o token foi renovado sozinho e as escritas chegaram ao servidor.
- [x] Android 15 (emulador): login, sincronização entre aparelhos (registro do iOS aparece no Android, com a foto) e criação de registro.
- [x] Fluxos E2E do repositório (`e2e/`) executados duas vezes seguidas cada, sem falhas.

## Estrutura

```
src/
  app/                 rotas (Expo Router): login, lista, novo, detalhe/edição
  domain/report.ts     tipos, rótulos e schema zod (fonte única de verdade)
  data/                SQLite (migrations + repositório local) e Supabase (remoto)
  sync/                motor de sync (puro), serviço (fila única) e provider (gatilhos)
  features/            auth e reports (hooks de dados, formulário, lista)
  lib/                 supabase, armazenamento seguro, fotos
  ui/                  componentes e tema
supabase/migrations/   schema, RLS, trigger LWW, bucket e policies
```
