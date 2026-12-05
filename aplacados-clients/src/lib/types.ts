export const STATUTS = ["Nouveau", "Intéressé", "En discussion", "Client gagné", "Perdu"] as const;
export type Statut = (typeof STATUTS)[number];

export type TypeActivite = "note" | "appel" | "whatsapp" | "rdv" | "email" | "relance" | "systeme";

export interface Client {
  id: string;
  user_id?: string;
  nom: string;
  societe: string;
  telephone: string;
  whatsapp: string;
  email: string;
  ville: string;
  type_projet: string;
  statut: Statut;
  date_ajout: string;
  dernier_contact: string | null;
  prochaine_relance: string | null;
  relance_note: string;
  updated_at?: string;
}

export interface Activite {
  id: string;
  user_id?: string;
  client_id: string;
  type: TypeActivite;
  contenu: string;
  date: string;
  updated_at?: string;
}

export type ClientInput = Omit<Client, "id" | "user_id" | "updated_at" | "date_ajout"> & { date_ajout?: string };
export type ActiviteInput = Omit<Activite, "id" | "user_id" | "updated_at">;

export interface Utilisateur {
  id: string;
  email: string;
}

export type Changement =
  | { table: "clients"; type: "upsert"; row: Client }
  | { table: "clients"; type: "delete"; id: string }
  | { table: "activites"; type: "upsert"; row: Activite }
  | { table: "activites"; type: "delete"; id: string };
