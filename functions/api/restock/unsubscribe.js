import { unsubscribe } from "../../_restock.js";
export const onRequestPost = ({ request, env }) => unsubscribe(request, env);
