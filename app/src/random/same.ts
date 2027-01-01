/** "Inn" and "inn" are the same, and "IŞIK" and "ışık" as well. */
export const lowered = (name: string) => name.trim().toLocaleLowerCase("tr").replace(/ı/g, "i");
