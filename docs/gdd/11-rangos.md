# 11. Polvo de estrellas, tienda y títulos

*Llega con la fase 6. Rediseñado el 9 de noviembre de 2026: los puntos pasan a ser una moneda que
se gasta, y los rangos se quedan solo como títulos.*

Cada logro da **polvo de estrellas** (sus puntos). El polvo se gasta en la **Tienda del dios** en
poderes y extras que tienen candado. Así los puntos tienen un uso claro: el jugador decide qué abre
primero. La regla de siempre se mantiene: **el logro o la compra, lo que llegue antes**. Un objetivo
difícil nunca bloquea el resto del juego.

## Cómo se gana el polvo

- **Solo con logros**, una vez cada uno. Ni las estrellas ni las supernovas dan polvo por repetirlas,
  así que no hay nada que farmear: el polvo total es finito (unos 202 al cerrar la fase 6 y unos
  272 al terminar el Anexo 1).
- El polvo llega con la medalla: «Bum · +2 de polvo». La ficha de un logro dice cuánto da y, si ya
  se consiguió, cuánto dio; la pantalla de logros, el polvo ganado.
- **Las leyes cambian cuánto da un logro.** Cuanto más fáciles pone las cosas una ley, menos polvo
  da cada logro conseguido mientras está así. La pantalla de leyes tiene un indicador, «Polvo por
  logro: 70 %», que se mueve al tocar los deslizadores e interruptores, y cada ley marca si está
  quitando polvo. Con las leyes normales es el 100 %. Las leyes que lo ponen más difícil no
  dan más (el 100 % es el máximo).
- Se aplica el porcentaje que había **al conseguir** el logro, redondeando hacia arriba: un logro
  nunca da menos de 1.
- Los logros de la categoría G (Científico loco) piden cambiar las leyes, así que dan siempre su
  polvo entero (igual que no llevan asterisco).
- Al actualizar, una partida que ya tenía logros recibe su polvo entero (no se sabe con qué leyes
  se consiguió cada uno), y lo que ya estaba desbloqueado sigue desbloqueado, salvo los pinceles de
  vida de la superficie, que pasan a la tienda.

**Cuánto quita cada ley** (los pesos van en `data/`, para que el diseñador los ajuste). Cada ley
quita su peso como mucho, en proporción a lo que se aleja de lo normal hacia el lado fácil. El
porcentaje no baja nunca de un mínimo (propuesto: 25 %).

| Ley | Lado fácil | Peso propuesto |
| --- | --- | --- |
| Facilidad de la vida | por encima de 1 | 40 % |
| Metalicidad inicial | por encima de 0 | 30 % |
| Ritmo de las estrellas | por encima de 1 | 15 % |
| Gravedad | por encima de 1 (se encienden con menos gas) | 10 % |
| Fuerza de la fusión | por encima de 1 (más brillo y zona templada más ancha) | 10 % |
| Supernovas peligrosas | apagado | 15 % |
| Civilizaciones, Desintegración, Modo caos, Tamaño del mapa | (no quitan) | 0 |

## La Tienda del dios

Pantalla nueva con todo lo que tiene candado, en dos pestañas (Mapa y Superficie). Se abre con el
botón «Tienda» de la pantalla de logros, que enseña el polvo que queda; Cerrar vuelve a los logros.
Para comprar hay que tocar el artículo y luego «Comprar» en su ficha. Cada artículo enseña qué hace (una frase), su precio y la otra forma de conseguirlo
(«o gratis con el logro «Bum»»). Arriba, el polvo que tienes.

- **Lo comprado es para siempre** y vale en todos los universos, como los logros. Sin cargas ni usos.
- **Devolución:** si compras algo y luego consigues el logro que lo regalaba, el polvo vuelve
  («Bum te devuelve 10 de polvo»).
- **Nada que hoy sea gratis pasa a costar, salvo los tres pinceles de vida de la superficie**
  (Microbios, Animales y Tribu), que el diseñador quiere en la tienda. Se venden los 13 poderes con
  candado, esos tres pinceles, los extras que hoy solo da un logro y lo nuevo que llegue. Cada
  pincel de vida tiene también un logro que lo regala, así ningún logro que lo necesite (Primera
  ciudad, Arquitecto de continentes) queda imposible.
- **Comprar no salta las reglas:** Sembrar vida comprado te da el poder, no la vida; sigue
  necesitando sus elementos.
- **En un reto mandan sus restricciones:** si dice «sin cometas», el Cometa sale con candado aunque
  esté comprado. El editor lo da todo gratis.
- Precios por niveles en `data/shop.json` (archivo del diseñador). Precios de partida propuestos:

| Artículo | Precio | Gratis con |
| --- | --- | --- |
| Empujar | 3 | Hágase la luz |
| Encender a la fuerza | 3 | Casi, casi |
| Asteroide | 3 | Roca firme |
| Atraer | 6 | Dos en uno |
| Cometa | 6 | Agua |
| Meteorito (superficie) | 6 | Cinturón |
| Sequía (superficie) | 6 | Jardín |
| Bendecir (Maldecir sigue gratis) | 8 | Entre las estrellas |
| Plaga (superficie) | 8 | Chimeneas |
| Provocar supernova | 10 | Bum |
| Agujero negro | 10 | Oscuridad |
| Sembrar vida | 10 | Caldo primordial |
| Pandemia | 12 | Imperio |
| Microbios (superficie) | 6 | Caldo primordial (junto con Sembrar vida) |
| Animales (superficie) | 8 | Respira |
| Tribu (superficie) | 10 | Tribu |
| Paleta de nebulosas (cuando exista) | 4 | Flor cósmica |
| Cursor dorado (cuando exista) | 5 | Fiebre del oro |
| Escenario Cementerio (cuando exista) | 8 | Choque de titanes |
| Escenario Fin de los tiempos (cuando exista) | 12 | (solo en la tienda) |

Todo junto cuesta unos 144 de los 202 de la fase 6: hay que elegir, pero se puede comprar todo
sin conseguir todos los logros.

## Títulos

Los rangos ya no desbloquean nada: son **títulos** que dicen cuánto ha avanzado el dios. Se calculan
con el **polvo ganado en total**, no con el que queda, así que gastar nunca baja de título. Arriba de la
pantalla de logros (y en la tienda) hay una barra: «Te faltan 12 para Arquitecto de mundos». Al
subir de título sale un aviso como el de las medallas. Los umbrales van en `data/` (propuestos,
reescalados a los 202 puntos de la fase 6; se suben otra vez con el Anexo 1):

| Título | Polvo ganado |
| --- | --- |
| Chispa | 0 |
| Forjador de estrellas | 20 |
| Arquitecto de mundos | 50 |
| Jardinero de la vida | 90 |
| Dios de las estrellas | 135 |
| Forjador Supremo | Tabla periódica completa (118) |

Forjador Supremo es el trofeo final: además del título da el Universo dorado y los créditos del juego
con el nombre del jugador.

## Misiones

Arriba a la derecha, a la izquierda del Menú, hay un botón «Misiones» que despliega tres (durante un reto no sale: la franja del reto ocupa su sitio): los tres logros no conseguidos más cercanos
a lo que el jugador está haciendo (si acaba de encender una gigante azul, aparecen «Bum», «Corazón
de hierro» y «Faro»). Cada una muestra el nombre, la pista y el polvo que da; al tocarla se ve la
condición completa. Los ocultos no aparecen nunca en las misiones. Al conseguir un logro suena una
campana y la medalla entra desde arriba con el texto de «Lo que enseña» y el polvo ganado. Se queda 3
segundos y no pausa el juego.

## Pantalla de logros

Una pestaña por categoría, cada logro como medalla pixel art de 16 × 16 dibujada por el diseñador,
con la fecha de partida en que se consiguió, el polvo que dio y, si aplica, el asterisco de leyes
alteradas. Arriba, el título actual y la barra hasta el siguiente.
