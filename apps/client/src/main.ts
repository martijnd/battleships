import { createApp } from "vue";
import { createPinia } from "pinia";
import { createRouter, createWebHistory } from "vue-router";
import "./index.css";
import App from "./App.vue";
import HomeView from "./views/HomeView.vue";
import GameView from "./views/GameView.vue";

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: "/", component: HomeView },
    { path: "/g/:id", component: GameView, props: true },
    { path: "/:rest(.*)*", redirect: "/" },
  ],
});

createApp(App).use(createPinia()).use(router).mount("#app");
