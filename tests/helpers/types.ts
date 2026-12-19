export type DeepPartialNull<P> = P extends object
  ? {
    [K in keyof P]?: P[K] extends readonly (infer E)[]  // array check
      ? (DeepPartialNull<E>[] | null)
      : P[K] extends Record<PropertyKey, unknown>       // object check
        ? DeepPartialNull<P[K]>
        : P[K] | null;
    }
  : P | null;
