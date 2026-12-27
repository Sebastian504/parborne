/**
 * `?mock` on the dev server: a rider who is signed out races the test riders, without a server. A
 * signed-in rider gets the field of the development project.
 */
import type { FieldSource } from './controller';
import { routeFromFile } from './route';

export function mockFieldSource(
  server: FieldSource | undefined,
  base = import.meta.env.BASE_URL,
): FieldSource {
  return {
    signedIn: () => true,
    async field(courseId, course) {
      if (server?.signedIn()) return server.field(courseId, course);
      const { testField } = await import('./testRiders');
      const res = await fetch(`${base}routes/${courseId.replace('builtin:', '')}.json`);
      const route = routeFromFile(await res.json());
      if (!route.ok) throw new Error(route.error);
      return testField(courseId, route.value.route);
    },
  };
}
