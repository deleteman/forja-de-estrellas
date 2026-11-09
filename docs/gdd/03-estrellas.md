# 3. Reglas físicas: masa, vida y muerte de las estrellas

Una sola regla gobierna el juego: la masa de la bola de gas decide el color, la vida y la muerte de la estrella. El jugador no la lee en ningún sitio, la descubre comprimiendo más o menos gas. La masa se mide en soles (1 sol = la masa de nuestro Sol).

| Masa (soles) | Qué nace | Color y tamaño | Vida (millones de años) | Cómo muere | Qué deja |
| --- | --- | --- | --- | --- | --- |
| menos de 0,08 | Enana marrón | Granate oscuro, minúscula | Brilla débil 100 y se apaga | Se enfría sin más | Nada |
| 0,08 a 0,5 | Enana roja | Roja, pequeña, con fogonazos | Más de 1.000.000 (no muere en una partida) | No muere | Sigue ahí |
| 0,5 a 2 | Estrella tipo Sol | Amarilla o naranja, mediana | 10.000 (a 1 sol) | Se hincha en gigante roja y suelta una nebulosa planetaria | Enana blanca de carbono y oxígeno |
| 2 a 8 | Estrella blanca | Blanca, grande | 200 a 2.000 | Igual, más rápido y con nebulosa mayor | Enana blanca |
| 8 a 25 | Gigante azul | Azul, enorme | 10 a 50 | Supernova | Estrella de neutrones |
| más de 25 | Hipergigante | Azul brillante, gigantesca | 3 a 10 | Supernova (o colapso directo si pasa de 40) | Agujero negro |

La vida de una estrella sale de una fórmula simple que Claude Code puede implementar tal cual (resultado en millones de años, masa en soles):

```latex
T = 10000 \cdot M^{-2.5}
```

Con ella, una estrella de 2 soles vive 1.770 millones de años, una de 8 vive 55 y una de 25 vive 3. Una de 0,5 soles viviría 56.000 millones, más que la edad del universo. El brillo crece aún más deprisa que la masa (L = M elevado a 3,5), y de él depende dónde está la zona templada de sus planetas (sección 6).

**Fases visibles de una estrella tipo Sol.** Secuencia principal (amarilla y estable, el 90 % de su vida), gigante roja (se hincha 50 veces, se vuelve roja y engulle los planetas interiores, el 9 %), nebulosa planetaria (expulsa sus capas en una nube de colores que se expande 3 segundos y enriquece el gas), enana blanca (un punto blanco que se va apagando). Las masivas añaden un aviso: cuando empiezan a fundir hierro, la estrella parpadea en blanco 2 segundos antes de explotar. Es la señal para mirar.

**Fogonazos de las enanas rojas.** Cada 50 a 200 millones de años una enana roja lanza un fogonazo que llega a 0,3 UA, y se ve en la vista de sistema (una protuberancia, una onda y el aviso «¡Fogonazo!»). Las jóvenes son muy activas y se calman con la edad. Como su zona templada está precisamente ahí, la vida junto a una enana roja es posible pero muy difícil (logro «Lo imposible»): a la vida que aún no es civilización, un fogonazo puede matarla (35 %), hacerla mutar hacia arriba o hacia abajo una etapa (15 % cada una) o dejarla igual.

**Las estrellas comen gas.** Cada estrella se traga poco a poco el gas espeso que tiene encima, así que sus alrededores se vacían con el tiempo; si al engordar cambia de tipo, el diario lo apunta. Un velo de gas fino no se traga nunca, para que el mapa no se quede vacío.

**La enana blanca se enfría.** Nace brillando como un sol y se apaga hasta una dosmilésima en 5.000 millones de años, así que su zona templada se va acercando y puede aparecer vida junto a ella (logro «Calor prestado»). Si traga gas se calienta; si lo traga sola, lo acumula y estalla en novas que lanzan el gas lejos y dañan a sus planetas cercanos. Comprimir gas encima la engorda sin novas, hacia la supernova Ia.

**Combos: lo que pasa cuando chocan cuerpos**

| Choque o evento | Resultado | Lo que fabrica |
| --- | --- | --- |
| Dos estrellas vivas | Una estrella con la suma de masas y un destino nuevo | Lo que toque a su nueva masa |
| Enana blanca que recibe gas hasta pasar de 1,4 soles | Supernova de tipo Ia, no deja resto | Mucho hierro y níquel |
| Dos enanas blancas | Supernova de tipo Ia | Hierro, níquel, manganeso, cromo |
| Dos estrellas de neutrones | Kilonova: destello dorado y queda un agujero negro | Oro, platino, uranio y todos los pesados |
| Estrella de neutrones y agujero negro | Kilonova más débil | Pesados, en menor cantidad |
| Dos agujeros negros | Un agujero negro mayor y una onda gravitatoria que sacude la pantalla | Nada |
| Estrella que pasa junto a un agujero negro | Se estira y se desgarra (espaguetificación), el gas cae en espiral | Nada, pero el gas se recicla |
| Supernova a menos de 3 celdas de un planeta con vida | Extinción en ese planeta | Los elementos de siempre |
| Estallido de rayos gamma (poder) | Esteriliza todos los planetas en línea recta | Nada |
| Estrella gigante junto a una compañera pequeña | La grande le roba gas poco a poco (caníbal) | Cambia las masas de ambas |

La gravedad entre cuerpos es la de Newton simplificada: los cuerpos se atraen según su masa y el cuadrado de la distancia, y el gas cae despacio hacia los cuerpos cercanos. Con menos de 100 cuerpos en pantalla, calcular todas las parejas es barato y basta. La atracción llega entera hasta 6 casillas y se apaga en 4 más, así que dos estrellas lejanas no acaban chocando solas. Un cuerpo pesado alcanza más lejos (hasta 4 veces, según la raíz de su masa): un agujero negro atrae desde mucho más lejos que una enana roja.

**Estrellas múltiples.** Como en el cielo de verdad, muchas estrellas tienen pareja. Una nube grande que se enciende puede partirse en dos o más estrellas; el poder Órbita liga dos estrellas (la más ligera gira siempre alrededor de la más pesada, y un centro pesado liga desde más lejos), y dos que se cruzan cerca y despacio se capturan. Las estrellas de un sistema giran sobre raíles alrededor de su centro de masas, como los planetas, y el sistema entero se mueve como un solo cuerpo. Caben hasta 5: la pareja central y, por fuera, una estrella por nivel, cada una a al menos 5 veces la distancia de la anterior (así es estable, como Alfa Centauri). Ninguna órbita sale del mapa: si no cabe, Órbita no la liga, y un sistema que llega al borde rebota. Pendiente para más adelante: que un centro muy pesado, como un agujero negro, tenga muchas estrellas, cada una en su propia órbita.

| Pareja | Qué pasa | Por qué |
|---|---|---|
| Pareja cerrada (menos de 3 UA) | Los planetas giran alrededor de las dos, más allá de 3 veces su separación, y reciben la luz de ambas | Así son los planetas con dos soles reales |
| Pareja abierta | Cada estrella tiene sus planetas, por dentro de un tercio de la distancia a su compañera | Más lejos, la compañera los arranca |
| Zona prohibida | Un planeta que cae en ella sale despedido | Ninguna órbita es estable ahí |
| Gigante roja junto a su pareja | Le pasa gas: la compañera engorda y puede cambiar de tipo | Las gigantes sueltan sus capas |
| Enana blanca junto a una estrella viva | Novas repetidas y, al pasar de 1,4 soles, supernova Ia | Quema de golpe el hidrógeno que roba |
| Dos cadáveres en pareja | Se acercan en espiral millones de años y chocan: kilonova, Ia o fusión de agujeros | Pierden energía en ondas gravitatorias |
| Supernova en el sistema | La compañera puede salir disparada como estrella fugitiva | La estrella pierde de golpe casi toda su masa |

La vida en un planeta con dos soles tarda vez y media más en aparecer: el clima cambia más.
