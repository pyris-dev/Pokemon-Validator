declare namespace NodeJS {
  interface Require {
    (id: string, options: { optional: boolean }): any;
  }
}
