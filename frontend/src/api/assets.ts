import { get, jsonInit, request, send } from "./client";

export type Asset = {
  _id: string;
  name: string;
  price: number;
  purchaseDate: string;
};
export const fetchAssets = () => get<Asset[]>("/api/assets");

export async function createAsset(asset: {
  name: string;
  price: string;
  purchaseDate: string;
}) {
  const body = new FormData();
  Object.entries(asset).forEach(([k, v]) => body.append(k, v));
  return (await request("/api/assets", { method: "POST", body })).json();
}

export const updateAsset = (
  id: string,
  asset: { name: string; price: string; purchaseDate: string }
) => request(`/api/assets/${id}`, jsonInit("PUT", asset)).then((r) => r.json());

export const deleteAsset = (id: string) => send(`/api/assets/${id}`, "DELETE");
