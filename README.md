# Gerar Orçamento: orçamentos para representantes comerciais

Implementação do design do Figma "Cota" (produto renomeado para "Gerar Orçamento").

| Pasta       | O que é                                                                  |
| ----------- | ------------------------------------------------------------------------ |
| `frontend/` | Next.js 16 + TypeScript + Tailwind 4 (tokens do Figma em `globals.css`)  |
| `backend/`  | FastAPI (Python 3.12, `uv`): regras de negócio, cálculo dos totais e PDF |
| `supabase/` | Migrations, seed fictício e config do Supabase local                     |

## Arquitetura

- **Login** pelo Supabase Auth (e-mail e senha). O navegador só usa a chave pública.
- **Dados**: o frontend chama a API Python com o JWT do usuário. A API valida o token (JWKS) e
  executa cada consulta com `role authenticated` e as claims do usuário. Assim **as políticas RLS
  valem também no backend**, e um representante nunca vê dados de outro. A API não usa a
  chave `service_role`.
- **Imagens** (logo da indústria, foto do cliente) vão para o bucket privado `imagens`, na pasta
  `<user_id>/...`, com policies no `storage.objects`.
- **Orçamentos** guardam uma cópia (snapshot) dos dados da indústria, do cliente e dos itens.
  Editar ou excluir cadastros depois não altera orçamentos já gerados.
- **Totais**: o servidor é a fonte da verdade (Decimal). O navegador só mostra uma prévia.
  `Total Geral = Subtotal + IPI + ST − Desconto + Frete`; o desconto é aplicado sobre o subtotal.
- **Regra de embalagem**: produto "por embalagem" (CX/FD/PCT/DP/UN + unidades) aceita
  quantidade inteira; "por peso" aceita kg em múltiplos do valor cadastrado (ex.: de 5 em 5).
- **Offline (rascunho local + sincronia)**: o orçamento em edição é salvo no navegador a cada
  mudança. Ao salvar sem internet, ele entra numa fila local (coluna Sincronia = "Pendente") e é
  enviado quando a conexão volta. O id é gerado no aparelho, então reenviar é seguro (upsert).
  Gerar PDF precisa de internet.

## Rodando localmente

Pré-requisitos: Node 20.9+, Docker, [uv](https://docs.astral.sh/uv/).

```bash
# 1) Supabase local (portas 553xx para não conflitar com outros projetos)
npx supabase start          # a saída mostra as chaves; não cole a secret em lugar nenhum
npx supabase db reset       # aplica migrations + seed fictício (apaga os dados locais)

# 2) Variáveis de ambiente: copie os exemplos e preencha com `npx supabase status`
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env.local

# 3) API
cd backend && uv sync && uv run uvicorn cota_api.main:app --host 127.0.0.1 --port 8010 --reload

# 4) Frontend
cd frontend && npm install && npm run dev -- -H 127.0.0.1 -p 3010
```

Acesse http://127.0.0.1:3010 com o usuário de teste **demo@cota.example / cota123456**.

## Testes

```bash
cd backend && uv run pytest     # cálculos, PDF e integração (isolamento entre usuários via RLS)
cd frontend && npx tsc --noEmit && npm run lint && npm run build
```

## Indo para homologação/produção

- Fluxo de branches: desenvolva na `homologacao` e abra um pull request para a `main`, que é a
  branch de produção na Vercel.
- O GitHub Actions ([migrations.yml](.github/workflows/migrations.yml)) valida as migrations no
  pull request (banco descartável) e aplica as pendentes no Supabase após o merge na `main`.
  Precisa dos secrets `SUPABASE_ACCESS_TOKEN` e `SUPABASE_DB_PASSWORD` no repositório.
- Há **um só banco**: o preview da `homologacao` usa os mesmos dados da produção. Teste
  migrations no Supabase local antes, e não as aplique pelo painel (o histórico diverge).
- O deploy da Vercel roda em paralelo com o CI. Em mudanças que quebram compatibilidade, suba
  primeiro a migration compatível com o código antigo.
- Não rode o `seed.sql` fora do ambiente local.
- Em produção, configure `site_url` e `additional_redirect_urls` do Auth e o `CORS_ORIGINS` da API
  com o domínio real.

## Fora do escopo desta versão

- Integração com WhatsApp (conectar via QR Code e importar contatos). Os clientes já têm o campo
  `origem` (`manual`/`whatsapp`) pronto para ela.
- Versão mobile dedicada (o layout é responsivo, com menu lateral no celular).
- Cadastro de novos usuários pela interface (crie pelo painel do Supabase).
