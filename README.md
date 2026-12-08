# PokeArena ⚔️

Juego de combates Pokémon **en tiempo real** para navegador, con **multijugador por código** de sala.

Juega en: **https://kekotxu.github.io/pokearena/** (requiere GitHub Pages activado en `Settings > Pages`).

## Cómo jugar

1. **Crear partida**: genera un código de 5 caracteres. Compártelo con tu rival.
2. **Unirse**: el rival introduce el código y empieza el duelo.
3. Elige tu Pokémon de entre los 8 disponibles, pulsad **¡Listo!** y a pelear.
4. También puedes entrenar contra la CPU con **Práctica vs CPU** (sin conexión).

### Controles

| Acción | Tecla |
|---|---|
| Moverse (8 direcciones) | `WASD` o flechas |
| Esquiva (dash con invulnerabilidad) | `Espacio` |
| Ataques 1-4 | `1` `2` `3` `4` |

En móvil/tablet aparece un joystick virtual y botón de esquiva.

### Sistema de combate

- **Estamina**: cada ataque cuesta estamina; se regenera con el tiempo.
- **Enfriamiento (cooldown)**: cada movimiento tiene su tiempo de recarga.
- **Daño por tipos**: tabla de efectividad (Fuego, Agua, Planta, Eléctrico, Lucha, Fantasma, Veneno, Normal, Volador, Acero, Dragón y Siniestro) con mensajes de *¡Súper eficaz!*, *Poco eficaz* y *No afecta*.
- **Estados y apoyos**: quemadura, veneno, aturdimiento, escudos, regeneración, invulnerabilidad, furia…
- **Movimiento real**: arena vista desde arriba con desplazamiento libre en 8 direcciones, dash esquivable con frames de invulnerabilidad, rocas que cubren de proyectiles, embestidas y proyectiles con autoapuntado.

### Plantilla inicial (8 Pokémon)

Charizard, Venusaur, Blastoise, Pikachu, Machamp, Gengar, Snorlax y Lucario — cada uno con 4 movimientos propios.

## Tecnología

- HTML5 Canvas + JavaScript puro (sin build, sin dependencias locales).
- Multijugador P2P con [PeerJS](https://peerjs.com/) (WebRTC): el anfitrión es la simulación autoritativa y emite snapshots a 20 Hz; el invitado envía sus inputs e interpola.
- Sprites y animaciones de [PMD SpriteCollab](https://github.com/PMDCollab/SpriteCollab) **incluidos en el repo** (`assets/sprites/`, PNGs por animación + `AnimData.xml` con frames, duraciones y frame de impacto). No se depende de servicios externos para los gráficos.

## Créditos y licencia

- Sprites © Pokémon Mystery Dungeon, distribuidos por PMD SpriteCollab bajo [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/) (uso no comercial).
- Código de este juego: úsalo libremente.
