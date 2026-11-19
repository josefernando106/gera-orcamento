-- Dados FICTÍCIOS para desenvolvimento local (supabase db reset).
-- Nunca use dados reais de clientes aqui.
-- Login: demo@cota.example / cota123456

-- ---------------------------------------------------------------------------
-- Usuário demo
-- ---------------------------------------------------------------------------
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token
) values (
  '00000000-0000-0000-0000-000000000000',
  '11111111-1111-1111-1111-111111111111',
  'authenticated', 'authenticated', 'demo@cota.example',
  extensions.crypt('cota123456', extensions.gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"]}', '{"nome":"Carlos Silva"}', now(), now(),
  '', '', '', ''
);

insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values (
  gen_random_uuid(), '11111111-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111111',
  '{"sub":"11111111-1111-1111-1111-111111111111","email":"demo@cota.example","email_verified":true}',
  'email', now(), now(), now()
);

-- O trigger handle_new_user já criou o perfil; completa os dados do representante.
update public.profiles set
  login = 'carlos.silva',
  nome = 'Carlos Silva',
  vendedor = 'CS',
  empresa_razao_social = 'SILVA REPRESENTAÇÕES LTDA',
  empresa_endereco = 'Rua Exemplo, 100',
  empresa_cidade = 'CAMPO GRANDE',
  empresa_uf = 'MS',
  empresa_cep = '79000-000',
  empresa_fone = '(67) 3000-0000',
  empresa_email = 'contato@silvarep.example'
where id = '11111111-1111-1111-1111-111111111111';

-- As tabelas usam default auth.uid() para owner_id; no seed definimos explicitamente.
-- ---------------------------------------------------------------------------
-- Indústrias
-- ---------------------------------------------------------------------------
insert into public.industries (id, owner_id, razao_social, nome_fantasia, cnpj, inscricao_estadual, cep, uf, endereco, bairro, cidade, contato_nome, contato_fone, contato_email) values
  ('a0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'BÚFALO INDÚSTRIA LTDA', 'Búfalo', '11.111.111/0001-11', '111.111.111.111', '01000-000', 'SP', 'Av. Exemplo, 1000', 'Centro', 'São Paulo', 'Ana Souza', '(11) 3000-0001', 'vendas@bufalo.example'),
  ('a0000000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'ECMA INDÚSTRIA LTDA', 'Ecma', '22.222.222/0001-22', '222.222.222', '74000-000', 'GO', 'Rua Exemplo, 200', 'Setor Industrial', 'Goiânia', 'Bruno Lima', '(62) 3000-0002', 'vendas@ecma.example'),
  ('a0000000-0000-0000-0000-000000000003', '11111111-1111-1111-1111-111111111111', 'LAR INDÚSTRIA LTDA', 'Lar', '33.333.333/0001-33', '333.333.333', '80000-000', 'PR', 'Rua Exemplo, 300', 'Cidade Industrial', 'Curitiba', 'Carla Dias', '(41) 3000-0003', 'vendas@lar.example');

-- ---------------------------------------------------------------------------
-- Produtos — Búfalo (por embalagem)
-- ---------------------------------------------------------------------------
insert into public.products (owner_id, industry_id, codigo, descricao, venda_tipo, emb_tipo, unidades_por_emb, preco) values
  ('11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000001', '1501', 'Água Sanitária Búfalo 2L', 'embalagem', 'CX', 6, 33.39),
  ('11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000001', '1205', 'Desinfetante Pinho Búfalo Tradicional 750ML', 'embalagem', 'CX', 12, 24.15),
  ('11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000001', '1208', 'Desinfetante Pinho Búfalo Lavanda 750ML', 'embalagem', 'CX', 12, 24.15),
  ('11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000001', '1206', 'Desinfetante Pinho Búfalo Citrus 750ML', 'embalagem', 'CX', 12, 24.15),
  ('11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000001', '1207', 'Desinfetante Pinho Búfalo Marine 750ML', 'embalagem', 'CX', 12, 24.15),
  ('11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000001', '1209', 'Desinfetante Pinho Búfalo Eucalipto 750ML', 'embalagem', 'CX', 12, 24.15),
  ('11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000001', '1508', 'Desinfetante Pinho Búfalo Tradicional 2L', 'embalagem', 'CX', 6, 23.91),
  ('11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000001', '1511', 'Desinfetante Pinho Búfalo Lavanda 2L', 'embalagem', 'CX', 6, 23.91),
  ('11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000001', '1509', 'Desinfetante Pinho Búfalo Citrus 2L', 'embalagem', 'CX', 6, 23.91),
  ('11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000001', '1510', 'Desinfetante Pinho Búfalo Marine 2L', 'embalagem', 'CX', 6, 23.91),
  ('11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000001', '1520', 'Desinfetante Pinho Búfalo Tradicional 5L', 'embalagem', 'CX', 4, 52.80),
  ('11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000001', '1900', 'Removedor Multi-uso Eco Búfalo Tradicional 1L', 'embalagem', 'CX', 12, 63.41),
  ('11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000001', '1901', 'Removedor Multi-uso Eco Búfalo Orquídea Negra 1L', 'embalagem', 'CX', 12, 63.41),
  ('11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000001', '1902', 'Removedor Multi-uso Eco Búfalo Chá Branco 1L', 'embalagem', 'CX', 12, 63.41),
  ('11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000001', '1903', 'Removedor Multi-uso Eco Búfalo Lavanda 1L', 'embalagem', 'CX', 12, 63.41),
  ('11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000001', '1502', 'Lava Roupas Premium 2L', 'embalagem', 'CX', 6, 58.90),
  ('11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000001', '1503', 'Lava Roupas Líquido Búfalo Azul 2L', 'embalagem', 'CX', 6, 58.90),
  ('11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000001', '1494', 'Alvejante Búfalo White 2L', 'embalagem', 'CX', 6, 53.67),
  ('11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000001', '1495', 'Alvejante Búfalo Sem Cloro 2L', 'embalagem', 'CX', 6, 53.67),
  ('11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000001', '1496', 'Alvejante Búfalo Sem Cloro Lavanda 2L', 'embalagem', 'CX', 6, 53.67),
  ('11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000001', '1104', 'Querosene Búfalo Tradicional 1L', 'embalagem', 'CX', 12, 282.44),
  ('11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000001', '2110', 'Querosene Búfalo Perfumado Floral 500ML', 'embalagem', 'CX', 12, 163.76),
  ('11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000001', '2112', 'Querosene Búfalo Perfumado Lavanda 500ML', 'embalagem', 'CX', 12, 163.76),
  ('11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000001', '2120', 'Querosene Búfalo Perfumado Eucalipto 500ML', 'embalagem', 'CX', 12, 163.76),
  ('11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000001', '2111', 'Querosene Búfalo Perfumado Jasmim 500ML', 'embalagem', 'CX', 12, 163.76),
  ('11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000001', '1109', 'Aguarrás Búfalo 1L', 'embalagem', 'CX', 12, 292.10),
  ('11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000001', '1007', 'Álcool Com Bicarbonato Tradicional 750ML', 'embalagem', 'CX', 12, 30.16),
  ('11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000001', '1008', 'Álcool Com Bicarbonato Lavanda 750ML', 'embalagem', 'CX', 12, 30.16);

-- Ecma (sacolas por peso + filmes por embalagem)
insert into public.products (owner_id, industry_id, codigo, descricao, venda_tipo, multiplo, preco) values
  ('11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000002', 'SAC3040', 'Sacola Plástica 30×40 Branca', 'peso', 5, 12.90),
  ('11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000002', 'SAC4050', 'Sacola Plástica 40×50 Branca', 'peso', 5, 12.90),
  ('11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000002', 'SAC5060', 'Sacola Plástica 50×60 Branca', 'peso', 5, 13.40),
  ('11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000002', 'SAC6080', 'Sacola Plástica 60×80 Branca', 'peso', 5, 13.40),
  ('11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000002', 'BOB2535', 'Bobina Picotada 25×35', 'peso', 1, 15.20),
  ('11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000002', 'BOB3040', 'Bobina Picotada 30×40', 'peso', 1, 15.20);

insert into public.products (owner_id, industry_id, codigo, descricao, venda_tipo, emb_tipo, unidades_por_emb, preco, ipi) values
  ('11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000002', 'LIX30', 'Saco de Lixo 30L Preto', 'embalagem', 'FD', 10, 42.50, 5),
  ('11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000002', 'LIX50', 'Saco de Lixo 50L Preto', 'embalagem', 'FD', 10, 51.80, 5),
  ('11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000002', 'LIX100', 'Saco de Lixo 100L Preto', 'embalagem', 'FD', 10, 74.30, 5),
  ('11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000002', 'FIL28', 'Filme PVC 28cm x 30m', 'embalagem', 'CX', 12, 61.20, 5),
  ('11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000002', 'FIL38', 'Filme PVC 38cm x 30m', 'embalagem', 'CX', 12, 68.40, 5);

-- Lar
insert into public.products (owner_id, industry_id, codigo, descricao, venda_tipo, emb_tipo, unidades_por_emb, preco, ipi, st) values
  ('11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000003', 'BF-1001', 'Água sanitária 2 L', 'embalagem', 'CX', 12, 28.90, 2.5, 2),
  ('11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000003', 'BF-1020', 'Detergente neutro 500 ml', 'embalagem', 'CX', 24, 42.50, 2, 2),
  ('11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000003', 'BF-1035', 'Sabão em pó 1 kg', 'embalagem', 'CX', 10, 61.20, 2, 2),
  ('11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000003', 'BF-2004', 'Esponja multiuso', 'embalagem', 'FD', 12, 14.80, 2, 2),
  ('11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000003', 'BF-2018', 'Vassoura de nylon', 'embalagem', 'UN', 1, 18.90, 2, 2);

-- ---------------------------------------------------------------------------
-- Clientes
-- ---------------------------------------------------------------------------
insert into public.clients (owner_id, nome, telefone, contato, cnpj, inscricao_estadual, email, cep, uf, endereco, bairro, cidade, origem) values
  ('11111111-1111-1111-1111-111111111111', 'Supermercado Bom Preço', '(67) 3321-0000', 'Marta', '12.345.678/0001-90', '28.000.001-1', 'compras@bompreco.example', '79000-001', 'MS', 'Rua das Flores, 100', 'Centro', 'Campo Grande', 'manual'),
  ('11111111-1111-1111-1111-111111111111', 'Mercadinho São José', '(67) 99999-0002', 'José', '98.765.432/0001-10', '28.000.002-2', 'contato@saojose.example', '79000-002', 'MS', 'Av. Principal, 200', 'Vila Nova', 'Campo Grande', 'manual'),
  ('11111111-1111-1111-1111-111111111111', 'Atacado Pantanal', '(67) 99999-0003', 'Paulo', '45.678.912/0001-33', '28.000.003-3', 'compras@pantanal.example', '79800-000', 'MS', 'Rod. Exemplo, km 3', 'Distrito Industrial', 'Dourados', 'manual'),
  ('11111111-1111-1111-1111-111111111111', 'Comercial Dois Irmãos', '(67) 99999-0004', null, null, null, null, null, null, null, null, null, 'whatsapp'),
  ('11111111-1111-1111-1111-111111111111', 'Empório Vila Nova', '(67) 99999-0005', null, null, null, null, null, null, null, null, null, 'whatsapp');
