export interface Endereco {
  endereco: string;
  bairro: string;
  cidade: string;
  uf: string;
}

/** Consulta o ViaCEP. Devolve null se o CEP não existir. */
export async function buscarCep(cep: string): Promise<Endereco | null> {
  const res = await fetch(`https://viacep.com.br/ws/${cep.replace(/\D/g, "")}/json/`);
  if (!res.ok) throw new Error("ViaCEP indisponível");
  const d = await res.json();
  if (d.erro) return null;
  return { endereco: d.logradouro ?? "", bairro: d.bairro ?? "", cidade: d.localidade ?? "", uf: d.uf ?? "" };
}
