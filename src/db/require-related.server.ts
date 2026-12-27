export type WithRelated<Row, Relation extends keyof Row> = Row & {
  [Key in Relation]: NonNullable<Row[Key]>
}

const matchHasRelated = <Row, Relation extends keyof Row>(
  row: Row,
  relation: Relation
): row is WithRelated<Row, Relation> => {
  return row[relation] !== null
}

export const requireRelated = <Row, Relation extends keyof Row & string>(
  row: Row,
  relation: Relation
) => {
  if (!matchHasRelated(row, relation)) {
    throw new Error(`Missing the required ${relation} of a database row`)
  }

  return row
}
