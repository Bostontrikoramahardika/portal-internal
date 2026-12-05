import NewMcuForm from './NewMcuForm'

type PageProps = {
  searchParams: Promise<{ nrp?: string }>
}

export default async function NewMcuPage({ searchParams }: PageProps) {
  const { nrp = '' } = await searchParams
  return <NewMcuForm initialNrp={nrp} />
}
