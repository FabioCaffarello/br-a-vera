# ADR-0003 — Container de DI manual, sem NestJS e sem decorators

**Status:** aceito · **Data:** 2026-09-02 (herdada do marketflix)

## Contexto

A arquitetura de referência (FC3) usa NestJS: `@Module`, `@Injectable`, providers com
`useFactory`/`inject`, e `class-validator` com `emitDecoratorMetadata`.

Next.js não tem container. Rodar Nest ao lado do Next significa dois runtimes, dois ciclos de vida
e nenhum ganho — Server Components e Server Actions já cumprem o papel de controllers. Além disso,
`emitDecoratorMetadata` sob SWC/Turbopack é território de bugs sutis, e nada aqui depende de
metadados de tipo em runtime.

## Decisão

Container próprio que aceita o **mesmo formato de provider** do Nest:

```ts
{ provide, useValue }
{ provide, useClass, inject? }
{ provide, useFactory, inject? }
{ provide, useExisting }
```

Cada contexto declara seus providers em `packages/composition/src/modules/<ctx>.providers.ts`, como
os `*.providers.ts` do FC3. Resolução recursiva, memoização de singleton, detecção de ciclo e
descarte em ordem reversa.

O token é um objeto com o tipo do que resolve embutido na fase de tipos (`Token<T>`), internado por
descrição num registro global — a identidade sobrevive ao bundler do Next duplicar o módulo. Os
helpers `provideFactory`/`provideClass` inferem os parâmetros da fábrica a partir de `inject`, então
trocar a ordem das dependências vira erro de compilação. `container.validate()` roda no boot, para
que token faltando ou ciclo apareçam na inicialização.

Instância única cacheada em `globalThis` para sobreviver ao Fast Refresh do Next em dev — sem isso,
cada edição de arquivo abriria uma nova conexão SQLite e vazaria descritores de arquivo.

## Consequências

**Positivas:** familiaridade com o padrão do FC3; sem decorators, sem `reflect-metadata`, sem
conflito com SWC; troca de implementação (in-memory ↔ drizzle) por um `useExisting`; container
testável isoladamente.

**Negativas:** sem escopos de request (não são necessários: um usuário, um processo); um container
próprio é código a manter, ainda que pequeno.
