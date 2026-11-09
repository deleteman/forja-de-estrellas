# 4. Nucleosíntesis: de dónde sale cada elemento

Cada elemento tiene en el juego una única fábrica principal, y para completar la tabla hay que provocar todos los tipos de muerte estelar y además criar una civilización avanzada. Esta tabla es la fuente de verdad para el archivo `elements.json` del proyecto.

| Fábrica | Elementos que desbloquea | Cómo se provoca en el juego |
| --- | --- | --- |
| El principio (ya están) | Hidrógeno (1), helio (2) | Empezar la partida |
| Rayos cósmicos sobre restos de supernova | Litio (3), berilio (4), boro (5) | Dejar pasar 100 millones de años tras una supernova |
| Estrella tipo Sol en fase de gigante roja | Carbono (6), nitrógeno (7), oxígeno (8), flúor (9) y, por el proceso lento, estroncio (38), bario (56) y plomo (82) | Dejar vivir y morir una estrella de 0,5 a 8 soles |
| Interior de una estrella masiva (viva) | Del neón (10) al hierro (26): neón, sodio, magnesio, aluminio, silicio, fósforo, azufre, cloro, argón, potasio, calcio, escandio, titanio, vanadio, cromo, manganeso, hierro | Una estrella de más de 8 soles llega al final de su vida |
| Supernova de colapso | Del cobalto (27) al estaño (50): cobalto, níquel, cobre, zinc, galio, germanio, arsénico, selenio, bromo, kriptón, rubidio, itrio, circonio, niobio, molibdeno, rutenio, rodio, paladio, plata, cadmio, indio, estaño | La explosión de esa misma estrella |
| Supernova de tipo Ia (enana blanca) | Grandes cantidades de hierro, níquel, manganeso, cromo, titanio y vanadio | Alimentar una enana blanca o chocar dos |
| Kilonova (choque de estrellas de neutrones) | Del antimonio (51) al uranio (92): telurio, yodo, xenón, cesio, los 15 lantánidos, hafnio, tántalo, wolframio, renio, osmio, iridio, platino, oro, mercurio, talio, bismuto, torio, uranio | Chocar dos estrellas de neutrones |
| Desintegración radiactiva en planetas | Polonio (84), astato (85), radón (86), francio (87), radio (88), actinio (89), protactinio (91) | Un planeta rocoso con uranio y torio, 500 millones de años después |
| Laboratorios de una civilización | Del neptunio (93) al oganesón (118) | Una civilización en etapa Átomo o superior, un elemento cada 10 a 50 millones de años |
| Efímeros | Tecnecio (43) y prometio (61) | Aparecen parpadeando en una gigante roja y hay que tocarlos antes de que desaparezcan |

Tres detalles de diseño salen de aquí. El hierro es la frontera: una estrella viva no fabrica nada más pesado porque fusionar hierro no da energía, así que todo lo que hay después del 26 exige una explosión o un choque. El oro, el platino y el uranio solo salen de la kilonova, lo que convierte «chocar dos cadáveres de estrella» en la receta más codiciada del juego. Y los últimos 26 elementos no existen en la naturaleza: para completar la tabla hay que cuidar una civilización hasta que tenga laboratorios, lo que une la parte química con la parte WorldBox.

**Cuánto se fabrica.** Cada fábrica añade a las celdas de gas vecinas una cantidad de cada grupo de elementos proporcional a la masa de la estrella. Para la simulación no hace falta seguir 118 elementos por celda: basta con 8 grupos (hidrógeno, helio, ligeros, CNO, neón a hierro, cobalto a estaño, pesados, sintéticos), y la tabla periódica se ilumina por eventos («ha habido una kilonova») y no por cantidades. La riqueza del gas en todo lo que no es hidrógeno ni helio se llama metalicidad, se muestra como un porcentaje al tocar una celda, y es lo que decide si una estrella nueva tendrá planetas rocosos.
