export class RelationshipQuery {
  static readonly neighbors = `
    MATCH (snapshot:SeedextProjection:Snapshot {version:$version})
    OPTIONAL MATCH (a:SeedextProjection:Item)-[:BLOCKS|RESULTS_FROM|SUPERSEDES]->(b:SeedextProjection:Item)
    WHERE a.id IN $ids AND b.id IN $ids
    RETURN snapshot.version AS version, collect(a {source:a.id, target:b.id}) AS edges`;

  static readonly adjacent = `
    MATCH (:SeedextProjection:Snapshot {version:$version})
    MATCH (m:SeedextProjection:Meeting {id:$meetingId})
    OPTIONAL MATCH (m)-[:PRODUCED*0..1]->(n)-[r:BLOCKS|RESULTS_FROM|SUPERSEDES|UPDATES|SUGGESTS]-(other:SeedextProjection)
    WHERE n.meetingId IN $allowed AND other.meetingId IN $allowed
    RETURN m.id,collect(DISTINCT r.id) AS ids`;

  // Every prefix of an authorized path is also a match. Its final edge
  // suffices, even if several paths converge on the same item.
  static readonly traversal = `
    MATCH (:SeedextProjection:Snapshot {version:$version})
    MATCH (root:SeedextProjection:Item {id:$itemId,meetingId:$meetingId})
    WHERE root.meetingId IN $allowed AND (root:Action OR root:Decision)
    CALL (root) {
      CALL (root) {
        MATCH p=(root:Action)-[:BLOCKS*1..]->(:Action)
        WHERE all(n IN nodes(p) WHERE n.meetingId IN $allowed AND n.status='open')
        RETURN p
        UNION ALL
        MATCH p=(root:Action)<-[:BLOCKS*1..]-(:Action)
        WHERE all(n IN nodes(p) WHERE n.meetingId IN $allowed AND n.status='open')
        RETURN p
        UNION ALL
        MATCH p=(root:Decision)-[:SUPERSEDES*0..]->(:Decision)
        WHERE all(n IN nodes(p) WHERE n.meetingId IN $allowed)
        RETURN p
        UNION ALL
        MATCH p=(root:Decision)<-[:SUPERSEDES*1..]-(:Decision)
        WHERE all(n IN nodes(p) WHERE n.meetingId IN $allowed)
        RETURN p
      }
      WITH DISTINCT last(relationships(p)) AS edge, last(nodes(p)) AS endpoint
      OPTIONAL MATCH (endpoint:Decision)<-[r:RESULTS_FROM]-(a:Action {status:'open'})
      WHERE a.meetingId IN $allowed
      RETURN collect(DISTINCT edge.id) + collect(DISTINCT r.id) AS ids
    }
    RETURN ids`;
}
