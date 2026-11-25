/** Puerto de salida de reporting para saludar al Viajero por su nombre (P02, m1). */
export abstract class TravelerNameSource {
  abstract currentName(): Promise<string | null>;
}
