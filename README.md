# dame

dame é um jogo de damas em react + vite + typescript.

o projeto está sendo evoluído por etapas pequenas, sempre preservando o que já funciona.

## estado atual - https://dame-bt8u.onrender.com/

hoje o projeto já tem:

- modo local funcionando
- modo online inicial com sala por código
- sincronização de jogadas entre 2 jogadores
- link de convite com `?mode=online&room=CODIGO`
- trilha com player do youtube
- interface temática já trabalhada

## stack

- react
- vite
- typescript
- socket.io no online
- servidor node simples para sala e sincronização

## como rodar

instalar dependências:

```bash
npm install
```

rodar só o front:

```bash
npm run dev
```

rodar front + servidor online:

```bash
npm run dev:online
```

gerar build:

```bash
npm run build
```

subir a versão de produção:

```bash
npm run start
```

## portas usadas

- front em desenvolvimento: `http://localhost:5173`
- servidor online: `http://localhost:3001`

em produção, o servidor node serve o `dist` e o socket.io no mesmo domínio.

## variável opcional

se você quiser apontar o front para outro servidor durante o desenvolvimento:

```bash
VITE_SERVER_URL=http://localhost:3001
```

## como testar o online localmente

1. rode `npm run dev:online`
2. abra `http://localhost:5173` em duas abas ou em dois navegadores
3. em uma delas, escolha o modo `online` e clique em `criar sala`
4. copie o link de convite ou o código da sala
5. na outra, entre pelo link ou pelo código

## como o online está hoje

esta é a primeira fundação do multiplayer.

já existe:

- criação de sala
- entrada por código
- estado de partida compartilhável
- sincronização de jogadas
- reset de partida dentro da sala

ainda não existe:

- autenticação
- banco de dados
- persistência das salas
- reconexão avançada
- matchmaking

## estrutura do projeto

- `src/game`: tipos, estado serializável e regras puras da partida
- `src/hooks`: controllers do modo local e do modo online
- `src/online`: contratos de eventos da camada de rede
- `server`: servidor node com socket.io e salas em memória

## observações importantes

- o nome do jogo é sempre `dame`, em minúsculo
- a captura continua opcional, como foi decidido no projeto
- as salas ficam em memória
- se o servidor reiniciar, as salas somem

## deploy

para publicar o jogo com o online funcionando, use uma hospedagem que aceite processo node contínuo e websocket.

configuração atual do projeto:

- build command: `npm run build`
- start command: `npm run start`

o arquivo `render.yaml` já foi preparado para facilitar um deploy no render.
