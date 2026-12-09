const FIRST = [
  'Aruzhan', 'Alikhan', 'Aigerim', 'Nursultan', 'Dana', 'Timur', 'Madina', 'Yerlan',
  'Asel', 'Daniyar', 'Kamila', 'Arman', 'Zarina', 'Bekzat', 'Aliya', 'Sanzhar',
  'Alex', 'Maria', 'David', 'Emma', 'Lucas', 'Sofia', 'Leo', 'Mia',
];

/** A random display name not already taken (case-insensitive), e.g. "Aruzhan 47". */
export function randomName(taken: string[]): string {
  const lower = new Set(taken.map((n) => n.toLowerCase()));
  for (let i = 0; i < 1000; i++) {
    const name = `${FIRST[Math.floor(Math.random() * FIRST.length)]} ${10 + Math.floor(Math.random() * 90)}`;
    if (!lower.has(name.toLowerCase())) return name;
  }
  return `Person ${taken.length + 1}`;
}
