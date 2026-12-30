import { parseLevel } from '../src/core/level';
import { solve } from '../src/core/solver';
import { LEVELS } from '../src/levels';
for (const data of LEVELS) {
  const { board, state } = parseLevel(data);
  const s = solve(board, state);
  console.log(data.name, s?.length, s?.map((x) => `${x.robot + 1}${x.command.type === 'move' ? x.command.dir[0] : '!'}`).join(' '));
}
