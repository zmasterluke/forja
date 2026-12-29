# Forja

PWA de treino em casa: programação semanal, treino interativo com cronômetro, progressão de carga, cardio, medidas, fotos, nutrição e gamificação. Funciona offline e guarda tudo no próprio aparelho (IndexedDB). Não há servidor nem coleta de dados.

A biblioteca de exercícios foi feita para a estação **Gallant Elite X 65 kg (GEM65H27A-PT)**, com alternativas de peso corporal, mochila e objetos de casa.

## Desenvolver

```bash
npm ci
npm run dev        # servidor local
npm test           # cálculos, progressão, gamificação e backup
npm run build      # checa tipos e gera dist/
```

O site publicado é o conteúdo de `dist/`, no branch `gh-pages`.

## Organização

| Pasta | O que tem |
|---|---|
| `src/data` | Exercícios, treinos, programas de cardio e alimentos |
| `src/lib` | Banco local, estado, cálculos, gamificação e datas |
| `src/ui` | Componentes, gráficos, navegação e ilustrações |
| `src/screens` | Telas |
| `src/sw.js` | Modo offline; a lista de arquivos é preenchida no build |
| `scripts` | Geração dos ícones e da base de alimentos |

As ilustrações são desenhadas em código (`src/ui/Figure.tsx`): cada exercício define só as poses inicial e final. XP, níveis e recordes são calculados a partir dos registros, nunca armazenados.

## Fontes

- Estação: [guia de exercícios da Gallant](https://www.youtube.com/watch?v=mJAnOy_uOG0) e ficha do produto. O peso de cada placa não é informado, então o app pede esse valor.
- Alimentos: TACO, 4ª edição (NEPA/UNICAMP, 2011). Medidas caseiras: IBGE, POF 2008-2009. Extraídos do pacote [taco-br-mcp](https://github.com/ianhudsonai/taco-br-mcp) (MIT), que relaciona as duas tabelas.
- Gasto calórico: 2024 Adult Compendium of Physical Activities.
- Fonte tipográfica: Archivo (OFL). Ícones: Lucide (ISC).

As sugestões do app são orientativas e não substituem um profissional.

## Avatar 3D

`scripts/build-avatar.py` esculpe o corpo-base e o short e grava `public/avatar.bin`. `src/lib/avatar.ts` deforma essa malha: para cada configuração, `solve` ajusta o corpo até que as medidas tiradas da própria malha batam com as pedidas. `src/ui/avatar3d.ts` desenha com three.js, carregado só nessa tela. As configurações ficam em `kv/avatar` e nunca leem nem gravam peso, medidas ou perfil.
