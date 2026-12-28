<div align="center">

<img src="https://capsule-render.vercel.app/api?type=venom&color=0:6366f1,50:ec4899,100:f59e0b&height=300&section=header&text=CollabCanvas&fontSize=82&fontColor=ffffff&animation=twinkling&fontAlignY=38&desc=One%20shared%20space%20Infinite%20possibilities&descSize=26&descAlignY=62&stroke=ffffff&strokeWidth=1" alt="CollabCanvas banner" width="100%"/>

<a href="https://git.io/typing-svg">
  <img src="https://readme-typing-svg.demolab.com?font=Fira+Code&weight=600&size=24&duration=3000&pause=900&color=EC4899&center=true&vCenter=true&width=780&height=50&lines=A+collaborative+canvas.;One+shared+space.+Infinite+possibilities.;Draw+%E2%80%A2+Brainstorm+%E2%80%A2+Collaborate+in+real+time" alt="Typing SVG" />
</a>

<br/>

<a href="https://collab-canvas-ochre.vercel.app">
  <img src="https://img.shields.io/badge/🚀%20LIVE%20APP-OPEN%20COLLABCANVAS-6366f1?style=for-the-badge" alt="Live App"/>
</a>

**🌐 Live URL:** [collab-canvas-ochre.vercel.app](https://collab-canvas-ochre.vercel.app)

<br/>

<img src="https://img.shields.io/badge/Frontend-Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white"/>
<img src="https://img.shields.io/badge/Backend-Render-46E3B7?style=for-the-badge&logo=render&logoColor=black"/>
<img src="https://img.shields.io/badge/Database-MongoDB%20Atlas-47A248?style=for-the-badge&logo=mongodb&logoColor=white"/>

<br/><br/>

<img src="https://img.shields.io/badge/React-61DAFB?style=flat-square&logo=react&logoColor=black"/>
<img src="https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white"/>
<img src="https://img.shields.io/badge/Vite-646CFF?style=flat-square&logo=vite&logoColor=white"/>
<img src="https://img.shields.io/badge/Tailwind_CSS_4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white"/>
<img src="https://img.shields.io/badge/Node.js-339933?style=flat-square&logo=nodedotjs&logoColor=white"/>
<img src="https://img.shields.io/badge/Express.js-000000?style=flat-square&logo=express&logoColor=white"/>
<img src="https://img.shields.io/badge/Socket.IO-010101?style=flat-square&logo=socketdotio&logoColor=white"/>
<img src="https://img.shields.io/badge/Playwright-2EAD33?style=flat-square&logo=playwright&logoColor=white"/>

<br/><br/>

[Live App](https://collab-canvas-ochre.vercel.app) • [Features](#-features) • [Architecture](#-architecture) • [Real-Time](#-how-real-time-collaboration-works) • [Setup](#-local-setup) • [Performance](#-real-time-performance) • [Deployment](#-deployment) • [Methodology](#-development-methodology) • [Author](#-author)

</div>

<br/>

> [!NOTE]
> **CollabCanvas** is a real-time collaborative whiteboard application that helps teams brainstorm, visualize ideas, organize information and work together in a shared digital workspace. It is built with **React, TypeScript, Node.js, Express, MongoDB and Socket.IO**, and combines an interactive canvas with persistent boards, secure authentication and live collaboration.

<img src="https://capsule-render.vercel.app/api?type=rect&color=gradient&customColorList=12,2,24&height=3" width="100%"/>

## 🌟 Overview

CollabCanvas provides a **shared workspace where multiple users edit the same whiteboard**. Users create boards, add and manipulate canvas elements, upload images, manage access permissions and see other participants' changes **in real time**.

The application is designed around three ideas:

<div align="center">

| 🧱 Modular frontend | 🔐 Secure backend API | 💾 Persistent storage |
|:---:|:---:|:---:|
| React + TypeScript client with Zustand state | Express server that authorizes every HTTP and socket operation | MongoDB Atlas for boards, elements, permissions and image metadata |

</div>

### 🧭 How people use it

```mermaid
%%{init: {'theme':'base','themeVariables':{'primaryColor':'#e0e7ff','primaryBorderColor':'#6366f1','lineColor':'#ec4899','fontSize':'15px'}}}%%
flowchart LR
    A["🔑 1. Sign in<br/>email or Google"] --> B["📋 2. Create<br/>a board"]
    B --> C["🎨 3. Draw and add<br/>notes, shapes, images"]
    C --> D["🔗 4. Share<br/>invitation link"]
    D --> E(["👥 5. Collaborate<br/>live together"])
    style A fill:#fde68a,stroke:#f59e0b
    style E fill:#bbf7d0,stroke:#22c55e
```

<img src="https://capsule-render.vercel.app/api?type=rect&color=gradient&customColorList=12,2,24&height=3" width="100%"/>

## ✨ Features

<details open>
<summary><b>🎨 Interactive Whiteboard</b></summary>

- Create and manage **multiple whiteboards**.
- **Pen and highlighter** drawing tools.
- Add **shapes, text and sticky notes**.
- **Select, move, resize, rotate and delete** objects, including keyboard editing.
- **Undo and redo** supported editing operations.
- **Persistent canvas state.**

</details>

<details open>
<summary><b>👥 Real-Time Collaboration</b></summary>

- Multiple users can work on a **shared board**.
- **Live participant presence** and **real-time cursor synchronization**.
- **Socket.IO**-based event communication.
- **Revision tracking** and **duplicate-operation protection**.
- **Reconnection and conflict recovery.**

</details>

<details>
<summary><b>🔐 Authentication and Security</b></summary>

- Email and password accounts.
- **Google sign-in** integration.
- **JWT-based HTTP-only cookie sessions.**
- Protected application routes.
- Input validation and rate limiting.
- CORS and CSRF protection.
- **Role-based board permissions.**

</details>

<details>
<summary><b>📋 Board Management</b></summary>

- Create, rename, duplicate and delete boards.
- Private boards, **favorites**, **search**, filter and organization.
- **Sharing** and **role management** for members.
- Invitation links created by board owners from **Share**. Recipients sign in and accept the invitation.

</details>

<details>
<summary><b>🖼️ Image Management</b></summary>

- **PNG, JPEG and WEBP** support.
- Maximum upload size: **10 MiB**.
- Image **signature and decoding validation**.
- **Private filesystem storage** with **MongoDB metadata**.
- **Authorized** image retrieval and deletion.
- Protection against deleting **images that are still referenced**.

</details>

<details>
<summary><b>🌗 Experience</b></summary>

- **Light and dark** themes.
- Responsive layouts.
- Reduced-motion support.

</details>

<img src="https://capsule-render.vercel.app/api?type=rect&color=gradient&customColorList=12,2,24&height=3" width="100%"/>

## 🧰 Technology Stack

<div align="center">

| Layer | Technologies |
|:---|:---|
| **Frontend** | React, TypeScript, Vite |
| **Styling** | Tailwind CSS 4 |
| **State Management** | Zustand |
| **Routing** | React Router |
| **Animations** | Motion for React |
| **Icons** | Lucide React |
| **Backend** | Node.js, Express.js (TypeScript) |
| **Database** | MongoDB Atlas with Mongoose |
| **Real-Time Communication** | Socket.IO |
| **Authentication** | JWT, HTTP-only cookies, Google OAuth |
| **Validation** | Zod |
| **Testing** | Playwright, backend test suite |
| **Hosting** | Vercel (frontend), Render (backend) |
| **Version Control** | Git and GitHub |

</div>

<img src="https://capsule-render.vercel.app/api?type=rect&color=gradient&customColorList=12,2,24&height=3" width="100%"/>

## 🧩 Architecture

```mermaid
%%{init: {'theme':'base','themeVariables':{'primaryColor':'#e0e7ff','primaryBorderColor':'#6366f1','lineColor':'#ec4899','fontSize':'15px'}}}%%
flowchart TD
    A(["👤 User Browser"]) --> B["⚛️ React + TypeScript Frontend<br/>Vercel"]
    B -- "REST API" --> C["⚙️ Express Backend<br/>Render"]
    B <-- "Socket.IO" --> C
    C --> F["🔐 Authentication and Authorization"]
    C --> G["📋 Board and Collaboration Services"]
    C --> H["🖼️ Image Storage Service"]
    G --> I[("🍃 MongoDB Atlas")]
    F --> I
    H --> I
    H --> J["💽 Private Local Filesystem"]
    style B fill:#dbeafe,stroke:#3b82f6
    style C fill:#dcfce7,stroke:#22c55e
    style I fill:#d1fae5,stroke:#059669
    style J fill:#fef3c7,stroke:#f59e0b
```

### 🏛️ Architecture principles

<div align="center">

| Principle | In practice |
|:---|:---|
| **Clear separation** | Frontend and backend are independent packages |
| **Authorized operations** | The server authorizes **HTTP and socket** operations |
| **Persistent data** | Board and element data live in MongoDB Atlas |
| **Real-time first** | Collaboration runs through Socket.IO |
| **Server-side checks** | Validation and permission enforcement happen on the server |
| **Safe writes** | Transactional mutations with **revision protection** and **operation IDs** against stale writes and duplicates |
| **Origin-checked mutations** | Mutations require the configured browser origin |

</div>

### 🛡️ Resilient client

The client recovers from **authoritative snapshots** and **retains pending changes in the current tab** until they are acknowledged or explicitly resolved.

<img src="https://capsule-render.vercel.app/api?type=rect&color=gradient&customColorList=12,2,24&height=3" width="100%"/>

## 🔄 How Real-Time Collaboration Works

### ✏️ A single edit, step by step

```mermaid
%%{init: {'theme':'base','themeVariables':{'primaryColor':'#e0e7ff','primaryBorderColor':'#6366f1','lineColor':'#ec4899','fontSize':'14px','actorBkg':'#e0e7ff','actorBorder':'#6366f1'}}}%%
sequenceDiagram
    participant A as 👤 Client A
    participant S as ⚙️ Server
    participant DB as 🍃 MongoDB Atlas
    participant B as 👥 Client B
    A->>S: send mutation (operation ID + base revision)
    S->>S: authorize and validate
    S->>DB: transaction: apply change and advance revision
    DB-->>S: committed
    S-->>A: acknowledgement
    S-->>B: broadcast ordered update
    B->>B: apply remote batch (no full board refetch)
```

<div align="center">

| Step | What happens | Why it matters |
|:---:|:---|:---|
| **1** | Client sends a mutation with an **operation ID** and revision | Lets the server detect **duplicates** and **stale writes** |
| **2** | Server **authorizes and validates** | Only permitted roles can change a board |
| **3** | Change and **revision advance** are saved in one transaction | Keeps every client on the same ordered history |
| **4** | Sender gets an **acknowledgement** | The pending change is confirmed |
| **5** | Other participants get an **ordered broadcast** | Everyone sees the edit live |

</div>

### 🔌 If the connection drops

```mermaid
%%{init: {'theme':'base','themeVariables':{'primaryColor':'#e0e7ff','primaryBorderColor':'#6366f1','lineColor':'#ec4899','fontSize':'15px'}}}%%
flowchart LR
    A["⚠️ Disconnect"] --> B["🔁 Socket reconnects"]
    B --> C["📥 Client loads an<br/>authoritative snapshot"]
    C --> D["📝 Pending edits kept<br/>in the tab"]
    D --> E{"Conflict?"}
    E -- "No" --> F(["✅ Edits acknowledged"])
    E -- "Yes" --> G(["🧑 User chooses:<br/>apply or discard"])
    style A fill:#fecaca,stroke:#ef4444
    style F fill:#bbf7d0,stroke:#22c55e
    style G fill:#fde68a,stroke:#f59e0b
```

> [!TIP]
> Performance choices on the server: it **combines authorization and revision advancement**, **batches consecutive creates**, and **avoids database reads for cursor movements**.

<img src="https://capsule-render.vercel.app/api?type=rect&color=gradient&customColorList=12,2,24&height=3" width="100%"/>

## 📸 Image Management Pipeline

```mermaid
%%{init: {'theme':'base','themeVariables':{'primaryColor':'#e0e7ff','primaryBorderColor':'#6366f1','lineColor':'#ec4899','fontSize':'15px'}}}%%
flowchart LR
    A["⬆️ Upload<br/>PNG, JPEG, WEBP<br/>up to 10 MiB"] --> B["🔍 Validate<br/>signature and decoding"]
    B --> C["💽 Save bytes in the<br/>private upload directory"]
    B --> D[("🍃 Save metadata<br/>and references in Atlas")]
    C --> E["🔐 Protected retrieval<br/>(session cookie)"]
    D --> E
    style B fill:#fde68a,stroke:#f59e0b
    style E fill:#bbf7d0,stroke:#22c55e
```

- Image **bytes** live in the server's managed local upload directory; **Atlas stores metadata and references**.
- Protected image requests use the **session cookie**.
- Deleting an image that is **still referenced** on a board is blocked.

<img src="https://capsule-render.vercel.app/api?type=rect&color=gradient&customColorList=12,2,24&height=3" width="100%"/>

## 📁 Project Structure

> The structure below is representative. Refer to the repository for the complete tree.

```text
CollabCanvas/
│
├── client/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── stores/
│   │   ├── hooks/
│   │   └── ...
│   ├── public/
│   └── package.json
│
├── server/
│   ├── src/
│   │   ├── auth/
│   │   ├── boardModels.ts
│   │   ├── boardRoutes.ts
│   │   ├── boardService.ts
│   │   ├── collaboration.ts
│   │   ├── imageModels.ts
│   │   ├── imageRoutes.ts
│   │   ├── imageService.ts
│   │   ├── imageStorage.ts
│   │   └── ...
│   └── package.json
│
├── docs/
│   ├── REALTIME_PERFORMANCE.md
│   └── FRONTEND_INTEGRATION_CONTRACTS.md
│
├── GOOGLE_OAUTH_SETUP.md
├── README.md
└── .gitignore
```

<img src="https://capsule-render.vercel.app/api?type=rect&color=gradient&customColorList=12,2,24&height=3" width="100%"/>

## 💻 Local Setup

### 📋 Prerequisites

- A current **Node.js** release compatible with the installed packages, and **npm**.
- **Git**.
- A **MongoDB Atlas** database with a **network access rule for your development IP**. No local MongoDB installation is required.
- Google OAuth credentials, only if you want to test Google sign-in.

### 1️⃣ Clone the repository

```bash
git clone <YOUR_GITHUB_REPOSITORY_URL>
cd CollabCanvas
```

### 2️⃣ Create the environment files

From the project root, copy the examples.

**Windows (PowerShell)**

```powershell
Copy-Item server/.env.example server/.env
Copy-Item client/.env.example client/.env
```

**macOS / Linux**

```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```

### 3️⃣ Configure the variables

<div align="center">

| File | Variable | Purpose |
|:---|:---|:---|
| `server/.env` | `MONGODB_URI` | Your Atlas connection string |
| `server/.env` | `JWT_SECRET` | Random secret, **at least 32 characters** |
| `server/.env` | `JWT_EXPIRES_SECONDS` | Session lifetime |
| `server/.env` | `CLIENT_ORIGIN` | `http://localhost:5173` for local development |
| `server/.env` | `PORT` | `5000` for local development |
| `server/.env` | `UPLOAD_DIR` | `uploads` for local development |
| `server/.env` | `GOOGLE_CLIENT_ID` | Public Google client ID |
| `client/.env` | `VITE_GOOGLE_CLIENT_ID` | The **same** public Google client ID |
| `client/.env` | `VITE_API_ORIGIN` | *Optional.* Use for a separately hosted API |
| `client/.env` | `VITE_DEV_API_TARGET` | *Optional.* Overrides the dev proxy target |

</div>

> [!WARNING]
> Keep `server/.env` private and **never put secrets in `VITE_` variables**. Anything with the `VITE_` prefix is visible in the browser.

**Google sign-in:** create a Google OAuth **web client** and add the exact frontend origin to its **authorized JavaScript origins**. This GIS credential flow does **not** need a client secret. See [Google setup](GOOGLE_OAUTH_SETUP.md).

The Vite dev server **proxies API and Socket.IO requests to port 5000**.

### 4️⃣ Run the server and the client

Use two terminals.

```bash
cd server
npm ci
npm run dev
```

```bash
cd client
npm ci
npm run dev
```

Open **http://localhost:5173**, sign in and create a board. Board owners create invitation links from **Share**, and recipients sign in to accept.

<img src="https://capsule-render.vercel.app/api?type=rect&color=gradient&customColorList=12,2,24&height=3" width="100%"/>

## ✅ Checks and Testing

### 🧪 Commands

<div align="center">

| Where | Commands |
|:---|:---|
| **`server`** | `npm run lint` · `npm run typecheck` · `npm test` · `npm run build` |
| **`client`** | `npm run lint` · `npm test` · `npm run build` |

</div>

- Set `RUN_LIVE_MONGO=1` in PowerShell before `npm test` to run **isolated Atlas integration tests**. The optional repository test uses `TEST_MONGODB_URI`.
- The existing **Playwright** suite uses isolated legacy fixtures.
- To test the **real API, two browser sessions and Atlas**, run:

```bash
npx playwright test --config playwright.live.config.ts
```

The live harness creates a **uniquely named test database** and a **temporary upload directory**. Browser tests use **Microsoft Edge**. The Google UI test uses a **mocked GIS callback** when `TEST_GOOGLE_UI=1`.

### 📊 Reported results

<div align="center">

| Test Area | Reported Result |
|:---|:---:|
| Backend tests | ✅ 15 passed, 1 skipped |
| Frontend Playwright tests | ✅ 67 passed, 1 skipped |
| Live two-client integration | ✅ 2 passed |
| ESLint | ✅ Passed |
| TypeScript | ✅ Passed |
| Backend production build | ✅ Passed |
| Frontend production build | ✅ Passed |

</div>

> Some optional tests require separately configured integration credentials or settings.

<img src="https://capsule-render.vercel.app/api?type=rect&color=gradient&customColorList=12,2,24&height=3" width="100%"/>

## ⚡ Real-Time Performance

The benchmark uses **two authenticated browser sessions and live MongoDB Atlas**.

<div align="center">

| Stage | p50 | p95 |
|:---|:---:|:---:|
| **Original baseline** | 356.6 ms | 423.3 ms |
| **After optimization** (5 final runs) | **191.8 to 199.7 ms** | Above 200 ms in all five runs |

</div>

> [!WARNING]
> The strict **200 ms p95 target is not yet achieved.** See [`docs/REALTIME_PERFORMANCE.md`](docs/REALTIME_PERFORMANCE.md) for the detailed results and limitations.

### 🔬 Phase 10 measurements

A local Windows Edge run against the configured Atlas cluster used **two independent browser contexts** and a separate pair of Socket.IO clients. These are **individual observations**, including browser automation overhead.

<div align="center">

| Measurement | Observed |
|:---|:---:|
| Board open to connected | 1,582 ms |
| Forced disconnect to recovered UI | 2,442 ms |
| Mutation acknowledgement | 419 ms |
| Sender to second socket | 420 ms |
| Server broadcast to second socket | 0 ms (at 1 ms clock resolution) |
| Image upload through UI | 436 ms |
| Protected image retrieval | 259 ms |
| 1,000-object board open | 2,025 ms |
| Idle animation frame median with 1,000 objects | 16.7 ms |

</div>

**What the numbers say**

- In the sampled collaboration operations, the server's measured **transaction work was 110 to 344 ms** and **commit took 52 to 70 ms**. **Atlas round trips dominate** the observed acknowledgement.
- On the client side, ordered remote batches are applied and **acknowledged operations are used without refetching the whole board**.
- Results vary with network and cluster location. The idle frame measurement is **not** a sustained drawing frame-rate guarantee.

<img src="https://capsule-render.vercel.app/api?type=rect&color=gradient&customColorList=12,2,24&height=3" width="100%"/>

## 🚀 Deployment

<div align="center">

| Component | Platform | Link |
|:---|:---:|:---|
| 🎨 **Frontend** | **Vercel** | [collab-canvas-ochre.vercel.app](https://collab-canvas-ochre.vercel.app) |
| ⚙️ **Backend + Socket.IO** | **Render** | Your Render service URL |
| 🍃 **Database** | **MongoDB Atlas** | n/a |
| 🖼️ **Image storage** | **Persistent backend disk** | n/a |

</div>

### 🎨 Frontend on Vercel

<div align="center">

| Setting | Value |
|:---|:---|
| **Root Directory** | `client` |
| **Build Command** | `npm run build` |
| **Output Directory** | `dist` |
| **Environment Variables** | `VITE_API_ORIGIN` (your Render backend URL), `VITE_GOOGLE_CLIENT_ID` |

</div>

> [!TIP]
> For a single-page app, deep links such as `/boards/123` need a **SPA fallback**. If refreshing a page returns 404, add a `vercel.json` in `client`:
>
> ```json
> { "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }] }
> ```

### ⚙️ Backend on Render

<div align="center">

| Setting | Value |
|:---|:---|
| **Root Directory** | `server` |
| **Build Command** | `npm ci && npm run build` |
| **Start Command** | `npm start` |
| **Environment Variables** | `MONGODB_URI`, `JWT_SECRET`, `JWT_EXPIRES_SECONDS`, `CLIENT_ORIGIN`, `GOOGLE_CLIENT_ID`, `UPLOAD_DIR`, plus the platform's `PORT` |

</div>

Set **`CLIENT_ORIGIN`** to the exact public frontend origin: `https://collab-canvas-ochre.vercel.app`.

### ✔️ Production checklist

- [ ] **HTTPS** everywhere.
- [ ] Exact public **`CLIENT_ORIGIN`** and correct **CORS** and **secure cookie** configuration.
- [ ] Production **Google OAuth** configuration, with the Vercel origin added to the authorized JavaScript origins.
- [ ] Secure environment variables (nothing secret in `VITE_` variables).
- [ ] **MongoDB Atlas network access** configured for the Render service.
- [ ] **Persistent, backed-up storage** for the upload directory, kept alongside Atlas backups.
- [ ] Production **authentication and collaboration verification**.

> [!CAUTION]
> - **Image storage:** Render's free filesystem is **not persistent**, so uploaded images can disappear after a restart or redeploy. Attach a **persistent disk** for production.
> - **Sleeping services:** free Render services may **sleep**, so the first request after idle can be slow.
> - **Two domains:** the frontend (Vercel) and API (Render) are on different origins, so confirm that CORS and session cookies work in the browsers you support. Where possible, using the **same public origin** for client and API is simpler.

<img src="https://capsule-render.vercel.app/api?type=rect&color=gradient&customColorList=12,2,24&height=3" width="100%"/>

## 🔐 Security

<div align="center">

| | | |
|:---|:---|:---|
| 🔑 Authenticated API access | 👮 Role-based board permissions | ✅ Server-side validation |
| 🍪 Secure HTTP-only session cookies | ⏱️ Rate limiting | 🌍 CORS and CSRF protection |
| 🖼️ Image signature and decoding validation | 🔒 Protected image retrieval | 📁 Safe file-storage handling |
| 🔁 Revision and duplicate-operation protection | | |

</div>

> [!IMPORTANT]
> Never expose database credentials, JWT secrets or private environment variables in frontend code, and never commit real credentials or `.env` files.

<img src="https://capsule-render.vercel.app/api?type=rect&color=gradient&customColorList=12,2,24&height=3" width="100%"/>

## 🧭 Development Methodology

CollabCanvas was built in **ten phases**, moving from the visible interface to the backend and then joining them. Building the frontend first made it possible to design the experience, then add the secure backend and real-time layer that make it collaborative.

```mermaid
%%{init: {'theme':'base','themeVariables':{'primaryColor':'#e0e7ff','primaryBorderColor':'#6366f1','lineColor':'#ec4899','fontSize':'14px'}}}%%
flowchart LR
    subgraph FE ["🎨 FRONTEND  (phases 1 to 5)"]
        direction LR
        P1["1"] --> P2["2"] --> P3["3"] --> P4["4"] --> P5["5"]
    end
    subgraph BE ["⚙️ BACKEND  (phases 6 to 9)"]
        direction LR
        P6["6"] --> P7["7"] --> P8["8"] --> P9["9"]
    end
    FE --> BE --> P10(["🔗 10  Integration<br/>and verification"])
    style FE fill:#dbeafe,stroke:#3b82f6
    style BE fill:#dcfce7,stroke:#22c55e
    style P10 fill:#fde68a,stroke:#f59e0b
```

<div align="center">

| Phase | What was built | In short |
|:---:|:---|:---|
| **1** | Frontend foundation and design system | Shared look, components and tokens |
| **2** | Landing page and authentication interface | Public entry and sign-in screens |
| **3** | Dashboard and board management | Create, find and organize boards |
| **4** | Whiteboard workspace and drawing engine | The canvas, tools and editing |
| **5** | Image placement and collaboration interface | Images, presence and cursors in the UI |
| **6** | Backend authentication and infrastructure | Server, database, sessions |
| **7** | Board APIs and permissions | Persistence and role-based access |
| **8** | Socket.IO real-time collaboration | Live sync, revisions, recovery |
| **9** | Secure image uploads and supporting features | Validated, private image storage |
| **10** | Frontend-backend integration and final verification | Joined, tested and measured |

</div>

> [!NOTE]
> **All ten implementation phases are complete.** Performance acceptance and some real-credential verification remain outstanding.

<img src="https://capsule-render.vercel.app/api?type=rect&color=gradient&customColorList=12,2,24&height=3" width="100%"/>

## 🚧 Known Limitations

<div align="center">

| ⚠️ Limitation | Details |
|:---|:---|
| **Latency target** | p95 mutation acknowledgement stays **above the 200 ms target** |
| **Single backend instance** | Local image storage and room locks assume **one instance**. Multi-instance needs shared storage and coordinated room events |
| **Image storage** | Needs **persistent storage and backups** |
| **Pending edits** | Kept in **tab session storage** and may be lost if the tab closes. The browser warns before leaving with pending edits |
| **Conflicts** | Require an **explicit choice** to apply or discard local changes |
| **Google sign-in** | Real sign-in needs a configured Google client and a legitimate Google account, plus production-credential verification |

</div>

> Consider these limitations before a public production launch.

### 📚 More documentation

- [Performance details](docs/REALTIME_PERFORMANCE.md)
- [Integration contracts](docs/FRONTEND_INTEGRATION_CONTRACTS.md)
- [Server guide](server/README.md)
- [Google setup](GOOGLE_OAUTH_SETUP.md)

<img src="https://capsule-render.vercel.app/api?type=rect&color=gradient&customColorList=12,2,24&height=3" width="100%"/>

## 🤝 Contributing

Contributions and suggestions are welcome.

1. Fork the repository.
2. Create a feature branch.
3. Implement your changes.
4. Run the relevant tests and checks.
5. Submit a pull request with a clear description.

> [!CAUTION]
> Please avoid committing secrets, generated build artifacts or local environment files.

## 📄 License

Add the project's chosen license before distributing or accepting external contributions.

<img src="https://capsule-render.vercel.app/api?type=rect&color=gradient&customColorList=12,2,24&height=3" width="100%"/>

## 🙋 Author

**Sayan Pal**

<div align="center">

| 🔗 Profile | Link |
|:---|:---|
| **LinkedIn** | [linkedin.com/in/sayanpal04](https://www.linkedin.com/in/sayanpal04/) |
| **Live App** | [collab-canvas-ochre.vercel.app](https://collab-canvas-ochre.vercel.app) |

</div>

<br/>

<div align="center">

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:6366f1,50:ec4899,100:f59e0b&height=140&section=footer" width="100%"/>

### ✍️ Made with ❤️ by **Sayan Pal**

<a href="https://www.linkedin.com/in/sayanpal04/">
  <img src="https://img.shields.io/badge/Connect%20on%20LinkedIn-Sayan%20Pal-0A66C2?style=for-the-badge&logo=linkedin&logoColor=white" alt="LinkedIn"/>
</a>

<br/><br/>

**CollabCanvas** — Built for ideas, designed for collaboration.

<sub>⭐ If you like this project, drop a star on the repo!</sub>

</div>
