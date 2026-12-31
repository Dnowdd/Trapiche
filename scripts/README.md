# scripts/

## `build-books.mjs` - catálogo da home

Lê [`scripts/data/book-list.mjs`](data/book-list.mjs), busca cada ISBN no ISBNdb e
grava `lib/data/books.json`. Esse arquivo alimenta a home, o login, as sugestões do
painel, a seção "Pra você ler depois", as linhas por categoria e `GET /api/books`.

```bash
npm run books
npm run books -- --candidates="Vidas Secas Graciliano Ramos"
```

Cada linha da lista é um livro brasileiro, com a edição fixada pelo ISBN:

```
"9786580309313 | Torto Arado | Itamar Vieira Junior | contemporaneo sertao familia raca",
```

- **Ordem:** a home mostra um livro por autor, na ordem em que os autores aparecem.
  Os primeiros 60 autores são a vitrine, então misture os gêneros ali.
- **Temas:** vêm de [`lib/themes.ts`](../lib/themes.ts) e decidem para quem o livro é
  recomendado e em quais linhas da home ele entra
  ([`lib/home-shelves.ts`](../lib/home-shelves.ts)). Os temas de autores estrangeiros ficam em
  [`lib/data/author-themes.ts`](../lib/data/author-themes.ts).
- **Título e autor** saem da lista, não do ISBNdb.

O script não grava nada se algum ISBN não existir, for repetido ou não tiver capa de
verdade. Para trocar a edição, use `--candidates`: ele lista as edições e o link de cada
capa.

Precisa de `ISBN_DB_API_KEY` no `.env`. Gasta 1 da cota diária por livro.

Ao cancelar o ISBNdb, `ISBNDB_RETIRED_AT` tira as capas do catálogo do ar. Depois disso,
apague `coverUrl` e `pages` de `lib/data/books.json`, porque a licença não deixa guardar
os dados deles.

## `build-cities.mjs` - cidades do autocomplete do perfil

Gera `lib/data/cities.json`, que `lib/cities.ts` usa para sugerir cidades: todos
os municípios do Brasil (IBGE) e as cidades do mundo com mais de 15 mil
habitantes (GeoNames, licença CC BY 4.0, creditada em `/sobre`).

```bash
node scripts/build-cities.mjs <pasta com os dados>
```

A pasta precisa ter estes arquivos, já descompactados:

| arquivo                | de onde vem                                                                                             |
| ---------------------- | ------------------------------------------------------------------------------------------------------- |
| `cities15000.txt`      | `https://download.geonames.org/export/dump/cities15000.zip`                                             |
| `alternateNamesV2.txt` | `https://download.geonames.org/export/dump/alternateNamesV2.zip`                                        |
| `admin1.txt`           | `https://download.geonames.org/export/dump/admin1CodesASCII.txt`                                        |
| `ibge.json`            | `https://servicodados.ibge.gov.br/api/v1/localidades/municipios?view=nivelado`                          |
| `pop.json`             | `https://servicodados.ibge.gov.br/api/v3/agregados/6579/periodos/-1/variaveis/9324?localidades=N6[all]` |
