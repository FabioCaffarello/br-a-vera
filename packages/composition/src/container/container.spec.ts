import { describe, expect, it, vi } from 'vitest';

import { Container, ContainerError } from './container';
import {
  provideClass,
  provideExisting,
  provideFactory,
  provideValue,
} from './provider';
import { token } from './token';

class Engine {
  constructor(readonly power: number) {}
}

class Car {
  constructor(
    readonly engine: Engine,
    readonly label: string,
  ) {}
}

const POWER = token<number>('Power');
const LABEL = token<string>('Label');
const ENGINE = token<Engine>('Engine');
const CAR = token<Car>('Car');

describe('Container', () => {
  describe('resolução', () => {
    it('devolve valores registrados', () => {
      const container = new Container().register(provideValue(POWER, 150));

      expect(container.get(POWER)).toBe(150);
    });

    it('resolve fábrica com dependências, na ordem declarada', () => {
      const container = new Container().register(
        provideValue(POWER, 150),
        provideFactory(ENGINE, [POWER], (power) => new Engine(power)),
      );

      expect(container.get(ENGINE).power).toBe(150);
    });

    it('resolve classe com dependências', () => {
      const container = new Container().register(
        provideValue(POWER, 150),
        provideValue(LABEL, 'v8'),
        provideFactory(ENGINE, [POWER], (power) => new Engine(power)),
        provideClass(CAR, [ENGINE, LABEL], Car),
      );

      const car = container.get(CAR);
      expect(car.engine.power).toBe(150);
      expect(car.label).toBe('v8');
    });

    it('resolve grafo em profundidade', () => {
      const container = new Container().register(
        provideValue(POWER, 150),
        provideValue(LABEL, 'v8'),
        provideFactory(ENGINE, [POWER], (power) => new Engine(power)),
        provideFactory(CAR, [ENGINE, LABEL], (engine, label) => new Car(engine, label)),
      );

      expect(container.get(CAR)).toBeInstanceOf(Car);
    });

    it('useExisting é alias, não instância nova', () => {
      const ALIAS = token<Engine>('EngineAlias');
      const container = new Container().register(
        provideValue(POWER, 150),
        provideFactory(ENGINE, [POWER], (power) => new Engine(power)),
        provideExisting(ALIAS, ENGINE),
      );

      expect(container.get(ALIAS)).toBe(container.get(ENGINE));
    });
  });

  describe('escopo', () => {
    it('singleton por padrão: a fábrica roda uma vez só', () => {
      const factory = vi.fn(() => new Engine(1));
      const container = new Container().register(provideFactory(ENGINE, [], factory));

      expect(container.get(ENGINE)).toBe(container.get(ENGINE));
      expect(factory).toHaveBeenCalledTimes(1);
    });

    it('transient cria uma instância por resolução', () => {
      const container = new Container().register(
        provideFactory(ENGINE, [], () => new Engine(1), { scope: 'transient' }),
      );

      expect(container.get(ENGINE)).not.toBe(container.get(ENGINE));
    });
  });

  describe('erros', () => {
    it('token não registrado, com a lista do que existe', () => {
      const container = new Container().register(provideValue(POWER, 1));

      expect(() => container.get(ENGINE)).toThrow(ContainerError);
      expect(() => container.get(ENGINE)).toThrow(/No provider registered for Engine/);
      expect(() => container.get(ENGINE)).toThrow(/Registered: Power/);
    });

    it('detecta ciclo e mostra o caminho', () => {
      const a = token<unknown>('A');
      const b = token<unknown>('B');
      const container = new Container().register(
        provideFactory(a, [b], (value) => value),
        provideFactory(b, [a], (value) => value),
      );

      expect(() => container.get(a)).toThrow(/Dependency cycle detected: A → B → A/);
    });

    it('detecta autorreferência', () => {
      const self = token<unknown>('Self');
      const container = new Container().register(
        provideFactory(self, [self], (value) => value),
      );

      expect(() => container.get(self)).toThrow(/Self → Self/);
    });

    it('registro posterior sobrescreve o anterior', () => {
      const container = new Container()
        .register(provideValue(POWER, 1))
        .register(provideValue(POWER, 2));

      expect(container.get(POWER)).toBe(2);
    });
  });

  describe('validate', () => {
    it('resolve tudo, expondo o problema no boot', () => {
      const container = new Container().register(
        provideFactory(ENGINE, [POWER], (power) => new Engine(power)),
      );

      expect(() => container.validate()).toThrow(/No provider registered for Power/);
    });

    it('passa quando o grafo está completo', () => {
      const container = new Container().register(
        provideValue(POWER, 150),
        provideFactory(ENGINE, [POWER], (power) => new Engine(power)),
      );

      expect(() => container.validate()).not.toThrow();
    });
  });

  describe('dispose', () => {
    it('descarta na ordem inversa da criação', async () => {
      const order: string[] = [];
      const container = new Container().register(
        provideValue(POWER, 150, { dispose: () => void order.push('power') }),
        provideFactory(ENGINE, [POWER], (power) => new Engine(power), {
          dispose: () => void order.push('engine'),
        }),
      );

      container.get(ENGINE);
      await container.dispose();

      // O dependente morre antes da dependência.
      expect(order).toStrictEqual(['engine', 'power']);
    });

    it('não descarta o que nunca foi criado', async () => {
      const dispose = vi.fn();
      const container = new Container().register(
        provideFactory(ENGINE, [], () => new Engine(1), { dispose }),
      );

      await container.dispose();

      expect(dispose).not.toHaveBeenCalled();
    });

    it('aguarda descarte assíncrono', async () => {
      let closed = false;
      const container = new Container().register(
        provideValue(POWER, 1, {
          dispose: async () => {
            await Promise.resolve();
            closed = true;
          },
        }),
      );

      container.get(POWER);
      await container.dispose();

      expect(closed).toBe(true);
    });

    it('recusa resolver depois de descartado', async () => {
      const container = new Container().register(provideValue(POWER, 1));
      await container.dispose();

      expect(() => container.get(POWER)).toThrow(/already disposed/);
    });

    it('é idempotente', async () => {
      const dispose = vi.fn();
      const container = new Container().register(
        provideValue(POWER, 1, { dispose }),
      );
      container.get(POWER);

      await container.dispose();
      await container.dispose();

      expect(dispose).toHaveBeenCalledTimes(1);
    });
  });

  it('has responde sem resolver', () => {
    const factory = vi.fn(() => new Engine(1));
    const container = new Container().register(provideFactory(ENGINE, [], factory));

    expect(container.has(ENGINE)).toBe(true);
    expect(container.has(CAR)).toBe(false);
    expect(factory).not.toHaveBeenCalled();
  });

  it('**tokens com a mesma descrição são o mesmo token**', () => {
    /*
     * A premissa deste teste mudou de propósito, e vale registrar por quê. Ele
     * afirmava o contrário — que a identidade por referência garante duas
     * chaves distintas para o mesmo nome — e essa garantia custava outra, mais
     * valiosa: o token precisa atravessar duas cópias do módulo.
     *
     * No Next isso é rotina. `instrumentation.ts` roda num grafo de módulos e um
     * Server Component em outro; o container é compartilhado por `globalThis`,
     * mas cada grafo criava os próprios objetos de token, e o `Map`, que compara
     * por referência, não achava nenhum. O sintoma:
     * `No provider registered for ResolveAssetUseCase` seguido da lista de
     * registrados **com `ResolveAssetUseCase` dentro**.
     *
     * Duas descrições iguais em contextos diferentes já seriam um bug; o
     * registro global apenas torna a colisão explícita em vez de silenciosa.
     */
    const first = token<number>('Repository');
    const second = token<number>('Repository');

    expect(first).toBe(second);

    const container = new Container().register(
      provideValue(first, 1),
      provideValue(second, 2),
    );

    /* O último registro vence, como em qualquer `Map`. */
    expect(container.get(first)).toBe(2);
  });
});
