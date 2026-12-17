import styles from "./loading.module.css";

export default function Loading() {
  return <div className="page today-page" role="status" aria-label="Loading Today" aria-busy="true">
    <header className="page-header today-page-header"><div><h1><span className="sr-only">Loading </span>Today</h1></div></header>
    <div data-skeleton="list" aria-hidden="true">
      <div className={styles.search} />
      {Array.from({ length: 6 }, (_, index) => <div className={styles.row} key={index}>
        <span className={styles.avatar} />
        <div className={styles.lines}><span className={styles.name} /><span className={styles.detail} /></div>
      </div>)}
    </div>
  </div>;
}
