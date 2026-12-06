import { subscribe } from "../../_restock.js";
export const onRequestPost = ({ request, env }) => subscribe(request, env);
