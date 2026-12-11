export const resolveLikePrisma = (value: unknown) => {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a fake answers with a plain promise where Prisma types its own PrismaPromise
  return Promise.resolve(value) as never
}
