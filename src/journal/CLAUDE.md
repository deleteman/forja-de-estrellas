# Notas de src/journal (diario e índice de nombrados)

Se carga al trabajar en esta carpeta. Las normas generales están en el CLAUDE.md de la raíz.

- Índice de nombrados: src/journal/named.ts (`NamedIndex`, escucha `star_named`, `planet_named`,
  `civ_born`, `civ_named` y `civ_seceded`, con el id en `civId` según `idField` de la tabla NAMING).
  `refresh(world)`, tras cada tanda de eventos, marca el año en que algo desaparece y apunta las
  civilizaciones vivas que falten (partidas de antes). Se guarda en la partida (`named`). Es la pestaña «Nombres» del diario
  (src/render/screens/namedList.ts). Una civilización atascada dice por qué en su estado y sale
  en color de aviso (`namedStuck`; el texto es `stuckReason` de render/ui/stuckText.ts, el mismo
  de la ficha); tocarla abre la ficha de su planeta en la vista del sistema.
- Diario del dios: src/journal/ (Chronicle escucha el bus; plantillas del diseñador en
  data/journal.json con `where` como los logros; textos en journal/text.ts). Se guarda en la
  partida (`chronicle`). Pantalla en src/render/screens/diaryScreen.ts.
- Diario: las plantillas usan `{star}`, `{planet}`, `{winner}`, `{loser}` (si el evento no los
  trae, journal/text.ts los saca de sus ids con el mundo) y `{cause}` («: una plaga»). Tocar una
  entrada va a lo más concreto que siga existiendo (render/screens/diaryTarget.ts, tabla `ID_IS`):
  ficha del planeta en su sistema, vista del sistema, estrella con su ficha o punto del mapa.
- Entradas agrupadas (fase 9): una plantilla con `group` junta las del mismo grupo y planeta (`id`)
  en una (Chronicle `absorb`: quita la vieja, guarda una copia con `grouped` = las que lleva dentro;
  el texto termina en «(y N más)», `groupedText`). Lo usan las catástrofes (`catastrophe`).
  `{degrees}` es el umbral del clima con signo (`at`, `climateDegrees`).
- Diario de lunas y terraformación (fase 10): plantillas de `moon_probed` (`hasLife`),
  `moon_base_lost`, `moon_freed` (`thaw`), `moon_thawed`, `moon_crater` (`extinction`) y
  `terraform_*`. `moon_freed` y `moon_thawed` llevan `name` (la luna). En diaryTarget el `id` de los
  tipos de `ID_IS` va antes que `planetId`: el sondeo lleva a la luna, no a su planeta.
