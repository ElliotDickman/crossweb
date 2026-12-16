// Better Auth references this optional server adapter in its public types.
// The Vite client cannot supply a Bun database.
declare module 'bun:sqlite' {
  export type Database = never
}
