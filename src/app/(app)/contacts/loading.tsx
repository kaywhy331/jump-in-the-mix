import styles from "./loading.module.css";

export default function Loading() {
  return <div className="contacts-page contacts-workspace">
    <section className="contacts-directory" role="status" aria-label="Loading contacts" aria-busy="true">
      <header className="contacts-page-header"><h1><span className="sr-only">Loading </span>Contacts</h1></header>
      <div data-skeleton="list" aria-hidden="true">
        <div className={styles.search} />
        <div className={styles.count} />
        {Array.from({ length: 6 }, (_, index) => <div className={styles.row} key={index}>
          <span className={styles.avatar} />
          <div className={styles.lines}><span className={styles.name} /><span className={styles.detail} /></div>
        </div>)}
      </div>
    </section>
  </div>;
}
