# EDM Lean — Shop Floor OS para Ferramentaria e Usinagem

> Kanban multi-setor, roteiro de peça, moldes com progresso real, folha A4, horas máquina e estoque de ferramenta — simples para o chão de fábrica, sem o peso de um ERP.

[![Vercel Deployment](https://img.shields.io/badge/Deploy-Vercel-black?logo=vercel)](https://edmlean.com.br)
[![Supabase](https://img.shields.io/badge/Database-Supabase-emerald?logo=supabase)](https://supabase.com)
[![React 18](https://img.shields.io/badge/Frontend-React%2018-cyan?logo=react)](https://react.dev)

- **Produção**: [https://edmlean.com.br](https://edmlean.com.br) (deploy automático da branch `main`)
- **Arquitetura & Regras de Negócio (para devs e IAs)**: veja [`ARCHITECTURE.md`](ARCHITECTURE.md)

---

## Principais Recursos
- **Multi-setor**: **Centro CNC**, **Eletroerosão a Fio (WEDM)**, **Convencional** (direto para setup, sem CAM) e **Serviço Externo** (terceiros).
- **Nova O.S. orientada por processo**: modal único sem rolagem que abre só os campos pertinentes ao processo (incluindo **Calculadora EDM** para fio e anexo de print via **`Ctrl+V`**).
- **Moldes & Grupos de O.S.**: tabela dedicada (`moldes`), seletor inteligente (`MoldeCombobox`), quadro de kanbans por molde, **% de evolução em tempo real** e relatório consolidado de horas.
- **Roteiro encadeado & Tempos reais**: cronômetro no servidor (descontando pausas), trava de máquina ocupada entre Set-up e Usinagem, aviso visual de etapa anterior pendente e acumulado de horas por processo.
- **Ciclo completo de entrega**: baixa de entrega (`entregue_em`) na Home, Carteira e Moldes, com histórico real por período no Dashboard e em Registros.
- **Estoque & Ferramental CNC**: movimentação auditada via RPC e soma automática de `horas_usadas` nas ferramentas físicas ao concluir O.S.
- **Indicadores honestos**: eficiência CAM (`previsto ÷ horas reais`), FPY, lead time, WIP e custo/hora por setor (sem inflar com 100% quando não há dado).

---

## Rodar Localmente

```bash
git clone https://github.com/michelfioravante-alt/edm-lean.git
cd edm-lean
npm install
# Copiar .env.example → .env (VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY)
npm run dev   # http://localhost:5174
npm run build
```

---

## Banco de Dados (Supabase)

Execute os scripts de [`supabase/sql/`](supabase/sql/) no **SQL Editor**, em ordem (`01_schema.sql` → `25_ciclos_pacote2.sql`). Todos após o `01` são idempotentes.

### Checklist de novo ambiente
1. Aplicar scripts `01`→`25` e validar **Security / Performance Advisors**.
2. Em **Auth → Providers**: habilitar E-mail/Senha (mín. 8 caracteres) e **Anonymous sign-ins** (para terminais `/join/{código}` + PIN).
3. Criar conta gestor, cadastrar máquinas/operadores pelo **Assistente de fábrica**, trocar PIN padrão `1234` e compartilhar `/join/{código}`.

---

## Licença
Desenvolvido para **EDM Lean / Módulo CNC** · © 2026.
