// O banco de teste no Postgres (EGO_TEST_PG=1) é síncrono: cada consulta trava a thread até o PGlite responder. Como
// os testes também são síncronos, o arquivo inteiro roda sem o event loop girar, e as respostas do vitest para a
// thread ficam paradas. Se o arquivo passa de 60 s (progress.test.ts chega perto), o vitest desiste e falha a rodada
// com "Timeout calling onTaskUpdate", mesmo com todos os testes passando. Entre um teste e outro, o loop gira uma vez.
import { beforeEach } from 'vitest';

beforeEach(() => new Promise<void>((ok) => setImmediate(ok)));
